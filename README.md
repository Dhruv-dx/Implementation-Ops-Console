# OMAP® Admin Operations Console

A unified admin console that brings four internal tools behind one UI. The home
screen shows four cards; each opens a full sub-dashboard:

| Card | What it does | Ported from |
|---|---|---|
| **Chats Review** | Browse agent chat sessions and their router traces (turns, tool calls, tokens, latency) per organization, in Dev / QA / UAT / Prod | `projects/chats per org` |
| **Tickets Automation** | Pull admin notes (Jira for Prod, MongoDB for Dev / QA / UAT) by org, agent and/or date, resolve session-log URLs, export to Excel / SharePoint / timesheet copy | `projects/POC/Jira-Ticket-Automation` |
| **OSD → IMAP** | Copy "Admin Note Created" tickets from OSD into IMAP for a date, with dedup + status transition (supports dry run) | `projects/POC/T2B` |
| **Close Tickets** | Find open tickets by summary pattern, select, and bulk-close with concurrent workers | `projects/POC/close tickets` |

## Run

```bash
pip install -r requirements.txt
copy .env.example .env   # then fill in credentials
python app.py            # http://127.0.0.1:8000
```

Everything — the frontend and all four modules' APIs — runs from this one process
on one port. There is no separate server per module and no reverse proxy; the
original four POC projects are no longer used at runtime (their logic was ported
into `services/`).

If port 8000 is already taken, either free it (`netstat -ano | findstr :8000` on
Windows, then stop that process) or change the port in the `uvicorn.run(...)` call
at the bottom of `app.py`.

## Structure

```
app.py                        # FastAPI entry point + JSON API routes + static file serving
services/
  jira_common.py              # Shared Jira auth / paginated JQL search / transitions
  mongo_common.py             # Per-environment MongoDB connections (chats + traces collections)
  chats.py                    # Chats Review logic (sessions + traces)
  ticket_automation.py        # Tickets Automation pipeline (Jira / MongoDB) + Excel generator
  sharepoint.py               # Push Ticket Automation rows into the shared SharePoint Excel
  osd_imap.py                 # OSD -> IMAP copier (with dry-run support)
  close_tickets.py            # Pattern search + concurrent bulk close
  comment_tickets.py          # Bulk internal note / customer reply on Jira tickets
  s3_dumps.py                 # List S3 dump files by agent_id + agent_version_id per env; presigned per-file download + zip of all
  ec2_scrapers.py             # Custom scraper registry (from the EC2 crontab); list timestamped run folders over SSH and download one (latest by default) as .tar.gz
static/
  index.html                  # Single-page shell (hash routing: #/chats, #/tickets-automation, #/osd-imap, #/close-tickets, #/comment-tix, #/s3-dumps)
  app.js                       # All view logic, API calls, rendering
  style.css                    # Dark admin theme + light colorful Chats Review / Traces cards
```

## Navigation

- The topbar is a 3-column layout: brand (left) · **Home** link (dead-center,
  bold, highlighted purple when you're on the home screen) · Back button (right,
  only shown once you're inside a module).
- Every navigable element — the four home cards, the Home link, and the Back
  button — is a real `<a href="#/...">`, not a `<button onclick="...">`. That
  means **Ctrl/Cmd+click** and **middle-click** open a module in a new tab, and
  right-click gives the normal "open in new tab / copy link" browser menu. A
  plain left-click still navigates in the same tab via the app's hash router.
- Routing is entirely client-side hash routing (`#/chats`, `#/tickets-automation`,
  `#/osd-imap`, `#/close-tickets`, `#/comment-tix`, `#/s3-dumps`) handled in `app.js`; there's no server-side
  page per module.

## Motion

Small, purposeful animations throughout (150–300ms, transform/opacity only):
staggered fade-in for the home cards and stat tiles, icon lift on card hover,
press feedback on buttons, a smooth expand/collapse for chat session cards
(instead of an instant toggle), staggered table-row reveals, and toasts that
fade/slide out instead of disappearing abruptly. All of it is disabled
automatically when the OS-level `prefers-reduced-motion` setting is on.

## Environments

Chats Review and Tickets Automation share the same environment selector
(Dev / QA / UAT / Prod pills). The selected environment decides which MongoDB is
queried; changing it clears the current results so data from two environments is
never mixed.

## Notes on Chats Review

Chats Review has a left side nav with two tabs, sharing one form (environment,
Organization ID, optional Session ID):

- **Chats** - session cards in a light, colorful style (distinct from the rest of
  the dark admin theme) to match the original product's conversation view:
  session ID header, calendar/message-count/category/sentiment/version meta row,
  purple "User" / pink "Assistant" message bubbles, a source-page badge, and green
  "Queries" / orange "Files Searched" tag grids.
- **Traces** - one expandable card per document in the `chats_traces` collection
  (latest 100, newest first; use Session ID to narrow down). The header shows
  turns, model, agent and version, total tokens, total latency, tool-call count and
  any error / sandbox badges. Expanded, each turn lists model, provider, stop
  reason, latency, the token breakdown, tool-loop iterations, queries, and every
  tool call (success / failed, latency, input and output). Steps, reasoning,
  provider metadata and channel / device metadata are collapsible JSON blocks.

## Notes on Tickets Automation

- **Prod** reads "Admin Note" tickets from Jira, filterable by Organization ID,
  Organization name and/or Agent name. Session-log URLs are resolved from the Prod
  chats collection.
- **Dev / QA / UAT** do not raise notes in Jira. They read the `note` field of
  sessions in that environment's chats collection instead. Chat documents only
  store `organization_id` and `agent_id` (no names), so the filters are
  Organization ID and Agent ID (the Agent input switches to "Agent ID"), and
  Organization name is Prod-only. Each row's "Ticket ID" is the session ID, and the
  Status column shows `note_status`.
- At least one filter **or a date range** is required. A date-only run picks every
  admin note created in that range (on Prod: every "Admin Note Created" ticket on
  the board). Dates are applied in the query itself, not after fetching.
- Results can be copied, downloaded as `.xlsx` (named with the environment and
  filter, e.g. `uat_2026-09-28_to_2026-09-28_sessions.xlsx`), or appended to the
  shared SharePoint workbook (existing tickets are skipped).

## Editing the frontend

`static/style.css` and `static/app.js` are loaded with a cache-busting query
string (`?v=N`) so browsers don't serve a stale copy after an edit. If you change
either file and don't see the update, bump the `v=` number in
`static/index.html` and hard-refresh (Ctrl+Shift+R).

## API

`env` is one of `dev`, `qa`, `uat`, `prod` (default `prod`).

- `GET  /api/chats/sessions?organization_id=&session_id=&env=`
- `GET  /api/chats/traces?organization_id=&session_id=&env=` - latest 100 traces
- `POST /api/ticket-automation/process` - `{org_id?, org_name?, agent_name?, date_from?, date_to?, env?}`
- `POST /api/ticket-automation/download` - same body, returns `.xlsx`
- `POST /api/ticket-automation/sharepoint` - same body, appends new rows to the SharePoint workbook
- `POST /api/osd-imap/copy` - `{date, dry_run, ticket_numbers?}`
- `POST /api/close-tickets/find` - `{pattern}`
- `POST /api/close-tickets/close` - `{keys: [...], workers}`
- `GET /api/s3-dumps/list?env=&agent_id=&agent_version_id=` - both IDs required; files under `<S3_DUMP_PREFIX_ENV>agents/{agent_id}/versions/{agent_version_id}/clean_files/` (newest first; S3 is asked for that exact prefix, no bucket scan). Returns the metadata (key, name, size, last modified) of every file, plus `total` and `total_size`; no file content
- `GET /api/s3-dumps/zip?env=&agent_id=&agent_version_id=` - all of those files as one zip (refused above 1 GB total; use the per-file links then)
- `GET /api/s3-dumps/link?env=&key=` - 5-minute presigned download URL for one object (key must be under the configured prefix)
- `GET /api/s3-dumps/scrapers` - the custom scrapers running on the EC2 server (the active jobs from its crontab; defined in `services/ec2_scrapers.py` `SCRAPERS`, no SSH needed)
- `GET /api/s3-dumps/scraper-runs?env=&scraper=` - SSHes into the env's EC2 server (paramiko/SFTP) and lists the scraper's timestamped output folders under `/home/dev-admin/<scraper dir>/data/`, newest first (sorted by last-modified time; the first is flagged `latest`)
- `GET /api/s3-dumps/scraper-download?env=&scraper=&folder=` - one run folder as a `.tar.gz`; an empty `folder` means the latest run. The server runs `tar -czf -` and streams it back in one round-trip, so it stays fast with many small files. Refused above 1 GB; `.env` files, keys, `.git` and `__pycache__` are excluded; `scraper` must be in the registry and `folder` must exist on the server, so the browser cannot request arbitrary paths
- `POST /api/comment-tickets/comment` - `{ticket_numbers, comment, mode}`; `mode` is `internal` (internal note) or `reply` (public reply to the customer), via the Jira Service Management request-comment API

## Environment (`.env`)

See `.env.example`. Jira credentials are shared by three modules; MongoDB is used
by Chats Review and Tickets Automation (SharePoint uses the `AZURE_*` and
`SHAREPOINT_EXCEL_URL` variables).

MongoDB is configured per environment with `_dev`, `_qa`, `_uat` and `_prod`
suffixes (Prod also falls back to the unsuffixed names):

```
mongo_connection_string_<env>     # required for every env
mongo_database_<env>              # falls back to mongo_database
mongo_collection_<env>            # chats collection; falls back to mongo_collection
mongo_traces_collection_<env>     # optional, defaults to chats_traces (same database)
AWS_ACCESS_KEY_ID_<ENV> / AWS_SECRET_ACCESS_KEY_<ENV> / AWS_REGION_<ENV>   # S3 Dumps credentials per env, e.g. _PROD, _DEV (needs s3:ListBucket + s3:GetObject; unsuffixed AWS_* names are a fallback)
AWS_BUCKET_NAME_<ENV>             # S3 Dumps bucket per env (falls back to AWS_BUCKET_NAME)
S3_DUMP_PREFIX_<ENV>              # optional key prefix to browse, e.g. dumps/ (falls back to S3_DUMP_PREFIX)
EC2_SCRAPER_HOSTS_<ENV>           # S3 Dumps custom scraper output: EC2 server IP/host (the first one is used); .env is re-read on every request, no restart needed
EC2_SSH_USER_<ENV>                # SSH login user, default dev-admin
EC2_SSH_PASSWORD_<ENV>            # SSH password (use this OR EC2_SSH_KEY_PATH_<ENV>, a private key (.pem) path on the machine running this console)
EC2_SSH_PORT_<ENV>                # optional, default 22
EC2_SSH_STRICT_HOST_KEY           # optional; "true" rejects hosts missing from known_hosts (default auto-adds)
SESSION_URL_BASE_<ENV>            # optional chat-log URL base for Tickets Automation links; defaults to https://platform-<env>.omapagents.ai/... (Prod: https://platform.omapagents.ai/...)
```

> Note: do not commit `.env` — the original POC folders contain live tokens in
> plaintext; those should be rotated and never copied into version control.
