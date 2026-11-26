"""OMAP(R) Admin Operations Console — unified entry point for the six internal tools:
Chats Review, Tickets Automation, OSD -> IMAP, Close Tickets, Comment on Tix, S3 Dumps.

Run:  python app.py   (serves http://127.0.0.1:8100)
"""
import os
import re
from datetime import date as date_type
from typing import Optional

from dotenv import load_dotenv

load_dotenv()

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

from services import chats, close_tickets, comment_tickets, ec2_scrapers, osd_imap, s3_dumps, sharepoint, ticket_automation
from services.ec2_scrapers import EC2Error
from services.jira_common import JiraError
from services.mongo_common import MongoConfigError
from services.s3_dumps import S3Error
from services.sharepoint import SharePointError

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")

app = FastAPI(title="OMAP® Admin Operations Console")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/")
async def index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


def _guard(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except (JiraError, MongoConfigError, SharePointError, S3Error, EC2Error) as e:
        raise HTTPException(502, str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Unexpected error: {e}")


# ---------------------------------------------------------------- Chats Review

@app.get("/api/chats/sessions")
async def chats_sessions(
    organization_id: int = Query(..., description="Organization ID"),
    session_id: str = Query("", description="Optional session ID filter"),
    env: str = Query("prod", description="dev / qa / uat / prod"),
):
    return _guard(chats.get_sessions, organization_id, session_id.strip(), env)


@app.get("/api/chats/traces")
async def chats_traces(
    organization_id: int = Query(..., description="Organization ID"),
    session_id: str = Query("", description="Optional session ID filter"),
    env: str = Query("prod", description="dev / qa / uat / prod"),
):
    return _guard(chats.get_traces, organization_id, session_id.strip(), env)


# ---------------------------------------------------------- Tickets Automation

class ProcessRequest(BaseModel):
    org_id: Optional[str] = ""
    org_name: Optional[str] = ""
    agent_name: Optional[str] = ""
    date_from: Optional[date_type] = None
    date_to: Optional[date_type] = None
    env: Optional[str] = "prod"


def _ta_filters(req: ProcessRequest) -> tuple[str, str, str]:
    org_id = (req.org_id or "").strip()
    org_name = (req.org_name or "").strip()
    agent_name = (req.agent_name or "").strip()
    if not org_id and not org_name and not agent_name and not req.date_from and not req.date_to:
        raise HTTPException(400, "Provide an Organization ID, Organization name, Agent name, or a date range")
    return org_id, org_name, agent_name


def _ta_label(org_id: str, org_name: str, agent_name: str, req: ProcessRequest) -> str:
    if org_id or org_name or agent_name:
        return org_id or org_name or agent_name
    return f"{req.date_from or 'start'}_to_{req.date_to or 'today'}"


@app.post("/api/ticket-automation/process")
async def ta_process(req: ProcessRequest):
    org_id, org_name, agent_name = _ta_filters(req)
    return _guard(ticket_automation.process, org_id, agent_name, org_name, req.date_from, req.date_to, req.env or "prod")


@app.post("/api/ticket-automation/download")
async def ta_download(req: ProcessRequest):
    org_id, org_name, agent_name = _ta_filters(req)
    result = _guard(ticket_automation.process, org_id, agent_name, org_name, req.date_from, req.date_to, req.env or "prod")
    if not result["rows"]:
        raise HTTPException(404, "No tickets found for the given filters")
    label = _ta_label(org_id, org_name, agent_name, req)
    if result.get("env", "prod") != "prod":
        label = f"{result['env']}_{label}"
    xlsx = ticket_automation.generate_excel(label, result["rows"], org_name)
    return Response(
        content=xlsx,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{label}_sessions.xlsx"'},
    )


@app.get("/api/ticket-automation/sharepoint/debug")
async def ta_sharepoint_debug():
    return {
        "cwd": os.getcwd(),
        "AZURE_TENANT_ID_set": bool(os.getenv("AZURE_TENANT_ID")),
        "AZURE_CLIENT_ID_set": bool(os.getenv("AZURE_CLIENT_ID")),
        "AZURE_CLIENT_SECRET_set": bool(os.getenv("AZURE_CLIENT_SECRET")),
        "SHAREPOINT_EXCEL_URL_set": bool(os.getenv("SHAREPOINT_EXCEL_URL")),
    }


@app.post("/api/ticket-automation/sharepoint")
async def ta_sharepoint(req: ProcessRequest):
    org_id, org_name, agent_name = _ta_filters(req)
    result = _guard(ticket_automation.process, org_id, agent_name, org_name, req.date_from, req.date_to, req.env or "prod")
    if not result["rows"]:
        raise HTTPException(404, "No tickets found for the given filters")
    return _guard(sharepoint.append_new_tickets, result["rows"], org_name)


# ------------------------------------------------------------------ OSD -> IMAP

class CopyRequest(BaseModel):
    date: date_type
    dry_run: bool = False
    ticket_numbers: Optional[str] = ""


@app.post("/api/osd-imap/copy")
async def osd_imap_copy(req: CopyRequest):
    ticket_keys = [k.strip() for k in re.split(r"[,\s]+", req.ticket_numbers or "") if k.strip()]
    return _guard(osd_imap.copy_admin_notes_for_date, req.date.isoformat(), req.dry_run, ticket_keys or None)


# ---------------------------------------------------------------- Close Tickets

class FindRequest(BaseModel):
    pattern: str


class CloseRequest(BaseModel):
    keys: list[str]
    workers: int = Field(default=close_tickets.DEFAULT_WORKERS, ge=1, le=100)


@app.post("/api/close-tickets/find")
async def ct_find(req: FindRequest):
    pattern = req.pattern.strip()
    if not pattern:
        raise HTTPException(400, "Search pattern is required")
    tickets = _guard(close_tickets.find_open_tickets, pattern)
    return {"pattern": pattern, "total": len(tickets), "tickets": tickets}


@app.post("/api/close-tickets/close")
async def ct_close(req: CloseRequest):
    if not req.keys:
        raise HTTPException(400, "No ticket keys provided")
    return _guard(close_tickets.close_tickets, req.keys, req.workers)


# ---------------------------------------------------------------- Comment on Tix

class CommentRequest(BaseModel):
    ticket_numbers: str
    comment: str
    mode: str  # "internal" (internal note) or "reply" (reply to customer)


@app.post("/api/comment-tickets/comment")
async def comment_tix(req: CommentRequest):
    return _guard(comment_tickets.add_comments, req.ticket_numbers, req.comment, req.mode)


# ------------------------------------------------------------------- S3 Dumps

@app.get("/api/s3-dumps/list")
async def s3_list(
    env: str = Query("prod", description="dev / qa / uat / prod"),
    agent_id: str = Query(..., description="Agent ID (required)"),
    agent_version_id: str = Query(..., description="Agent version ID (required)"),
):
    return _guard(s3_dumps.list_dumps, env, agent_id, agent_version_id)


@app.get("/api/s3-dumps/zip")
async def s3_zip(
    env: str = Query("prod", description="dev / qa / uat / prod"),
    agent_id: str = Query(..., description="Agent ID (required)"),
    agent_version_id: str = Query(..., description="Agent version ID (required)"),
):
    zip_path, filename = _guard(s3_dumps.zip_dumps, env, agent_id, agent_version_id)
    return FileResponse(zip_path, media_type="application/zip", filename=filename,
                        background=BackgroundTask(os.remove, zip_path))


@app.get("/api/s3-dumps/scrapers")
async def scraper_list():
    """The custom scrapers running on the EC2 server (from its crontab)."""
    return {"scrapers": ec2_scrapers.list_scrapers()}


@app.get("/api/s3-dumps/scraper-runs")
async def scraper_runs(
    scraper: str = Query(..., description="Scraper id from /scrapers"),
    env: str = Query("prod", description="dev / qa / uat / prod"),
):
    """Timestamped output folders of one scraper on EC2 (SSH/SFTP), newest first."""
    return await run_in_threadpool(_guard, ec2_scrapers.list_runs, env, scraper)


@app.get("/api/s3-dumps/scraper-download")
async def scraper_download(
    scraper: str = Query(..., description="Scraper id from /scrapers"),
    folder: str = Query("", description="Run folder name; empty = latest"),
    env: str = Query("prod", description="dev / qa / uat / prod"),
):
    """One scraper run folder (latest by default) from EC2 as a .tar.gz."""
    path, filename, _summary = await run_in_threadpool(_guard, ec2_scrapers.download_run, env, scraper, folder)
    return FileResponse(path, media_type="application/gzip", filename=filename,
                        background=BackgroundTask(os.remove, path))


@app.get("/api/s3-dumps/link")
async def s3_link(
    key: str = Query(..., description="S3 object key"),
    env: str = Query("prod", description="dev / qa / uat / prod"),
):
    return _guard(s3_dumps.presign_download, env, key)


if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8000, reload=True)
