"""Browse and download custom-scraper output folders from the EC2 server over SSH/SFTP.

Each scraper (see SCRAPERS, taken from the server's crontab) writes its output to
<scraper dir>/data/<scraper>_<timestamp>/. This module lists those run folders newest first and
zips one of them (the latest by default) for download.

Config (.env, re-read on every request so no restart is needed). `<name>_<env>` wins; the
unsuffixed name is a fallback:
    EC2_SCRAPER_HOSTS_<ENV>   server IP/host (first one is used)    e.g. EC2_SCRAPER_HOSTS_PROD=54.115.172.158
    EC2_SSH_USER_<ENV>        login user, default "dev-admin"
    EC2_SSH_PASSWORD_<ENV>    password login (use this OR a key)
    EC2_SSH_KEY_PATH_<ENV>    path to the private key (.pem) on the machine running this console
    EC2_SSH_PORT_<ENV>        optional, default 22
    EC2_SSH_STRICT_HOST_KEY   optional, "true" rejects hosts missing from known_hosts (default: auto-add)

Scraper and folder names are checked against the registry and the server's own listing, so the
browser cannot ask for arbitrary remote paths. Secrets (.env files, keys) are never zipped.
"""
import os
import posixpath
import shlex
import stat
import tempfile
from datetime import datetime, timezone

from dotenv import dotenv_values

from services.mongo_common import normalize_env

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_FILE = os.path.join(BASE_DIR, ".env")

MAX_ZIP_BYTES = 1_000_000_000      # abort if a folder exceeds this
CONNECT_TIMEOUT = 15
SERVER_ROOT = "/home/dev-admin"
DATA_SUBDIR = "data"
SKIP_DIRS = {".git", "__pycache__"}
SKIP_FILES = (".env", ".env.*", "*.pem", "*.key", "id_rsa*", "*.sock")

# (label, dir relative to SERVER_ROOT) - the active jobs in the server's crontab.
SCRAPERS = [
    ("VNV Fit - membership pricing", "cron-vnv-pricing/cron-vs-orchestrator"),
    ("VNV Fit - class schedule", "cron-vnv_cls-sch/cron-vs-orchestrator-updated"),
    ("FWC - membership pricing", "cron-fwc-pricing/cron-vs-orchestrator-updated"),
    ("Method Gym - class schedule", "cron-method_gym-cls_sch/cron-vs-orchestrator-latest"),
    ("Method Gym - pricing", "cron-method_gym-pricing/cron-vs-orchestrator-latest"),
    ("Fit19 - membership", "cron-fit19-membership/cron-vs-orchestrator"),
    ("Fit19 - class schedule", "cron-fit19-cls_sch/cron-vs-orchestrator"),
    ("Fit19 - class schedule (updated)", "cron-fit19-cls_sch/cron-vs-orchestrator-2"),
    ("Chuze - membership pricing", "cron-chuze-membership-pricing/cron-vs-orchestrator"),
    ("Chuze - class schedule", "cron-chuze-cls_sch/cron-vs-orchestrator"),
    ("Chuze - amenities", "cron-chuze-amenities/cron-vs-orchestrator"),
    ("Chuze - locations count", "cron-chuze-locs-count/cron-vs-orchestrator"),
    ("Fit Athletic - membership pricing", "cron-fitclubs-membership/cron-vs-orchestrator"),
    ("10 Fitness - pricing", "cron-10-fitness-pricing/cron-vs-orchestrator"),
    ("Inshape - special offer", "cron-inshape_offer/cron-vs-orchestrator"),
    ("Inshape - class schedule", "cron-inshape-cls-sch/cron-vs-orchestrator"),
    ("Inshape - membership", "cron-inshape-membership/cron-vs-orchestrator"),
    ("NFC - class schedule", "cron-NFC-cls_sch/cron-vs-orchestrator"),
    ("NFC - membership", "cron-nfc-membership/cron-vs-orchestrator"),
    ("YMCA NJ - events", "cron-ymca-nj-events/cron-vs-orchestrator"),
    ("YMCA NJ - class schedule", "cron-YMCA-NJ-cls-sch/cron-vs-orchestrator"),
    ("YMCA CKY - class schedule", "cron-YMCA-CKY-cls-sch/cron-vs-orchestrator-updated"),
    ("Harper scraper", "cron-harper-scraper/cron-vs-orchestrator"),
]
_BY_ID = {rel: label for label, rel in SCRAPERS}


class EC2Error(Exception):
    pass


def list_scrapers() -> list[dict]:
    return [{"id": rel, "label": label} for label, rel in SCRAPERS]


def _env_var(name: str, env: str, file_vals: dict) -> str:
    """Look in the .env file (read fresh) first, then the process environment."""
    for key in (f"{name}_{env.upper()}", f"{name}_{env}", name):
        for source in (file_vals, os.environ):
            if source.get(key) not in (None, ""):
                return str(source[key]).strip()
    return ""


def _config(env: str | None) -> dict:
    env = normalize_env(env)
    sfx = env.upper()
    file_vals = dotenv_values(ENV_FILE) if os.path.isfile(ENV_FILE) else {}
    hosts = [h.strip() for h in _env_var("EC2_SCRAPER_HOSTS", env, file_vals).split(",") if h.strip()]
    user = _env_var("EC2_SSH_USER", env, file_vals) or "dev-admin"
    password = _env_var("EC2_SSH_PASSWORD", env, file_vals)
    key_path = os.path.expanduser(_env_var("EC2_SSH_KEY_PATH", env, file_vals))
    if not hosts:
        where = f"found {ENV_FILE}" if file_vals else f"no .env file at {ENV_FILE}"
        raise EC2Error(f"Missing EC2 host for '{env}': set EC2_SCRAPER_HOSTS_{sfx}=<server ip> in .env ({where})")
    if not password and not key_path:
        raise EC2Error(f"Missing EC2 login for '{env}' in .env: set EC2_SSH_PASSWORD_{sfx} or EC2_SSH_KEY_PATH_{sfx}")
    if key_path and not os.path.isfile(key_path):
        raise EC2Error(f"SSH key file not found: {key_path}")
    port = _env_var("EC2_SSH_PORT", env, file_vals)
    strict = _env_var("EC2_SSH_STRICT_HOST_KEY", env, file_vals).lower() == "true"
    return {"env": env, "host": hosts[0], "user": user, "password": password or None,
            "key_path": key_path or None, "port": int(port) if port.isdigit() else 22, "strict": strict}


def _connect(cfg: dict):
    try:
        import paramiko
    except ImportError:
        raise EC2Error("paramiko is not installed. Run: pip install -r requirements.txt")

    client = paramiko.SSHClient()
    client.load_system_host_keys()
    client.set_missing_host_key_policy(paramiko.RejectPolicy() if cfg["strict"] else paramiko.AutoAddPolicy())
    host = cfg["host"]
    try:
        client.connect(host, port=cfg["port"], username=cfg["user"], password=cfg["password"],
                       key_filename=cfg["key_path"], timeout=CONNECT_TIMEOUT, banner_timeout=CONNECT_TIMEOUT,
                       auth_timeout=CONNECT_TIMEOUT, look_for_keys=False, allow_agent=False)
    except paramiko.AuthenticationException:
        raise EC2Error(f"{host}: SSH authentication failed (check the user and password/key in .env; "
                       "the server may have password login disabled)")
    except (paramiko.SSHException, OSError) as e:
        raise EC2Error(f"{host}: could not connect over SSH: {e}")
    return client


def _scraper_data_dir(scraper: str) -> tuple[str, str]:
    label = _BY_ID.get(scraper)
    if not label:
        raise EC2Error("Unknown scraper")
    return label, posixpath.join(SERVER_ROOT, scraper, DATA_SUBDIR)


def _run_folders(sftp, data_dir: str) -> list:
    try:
        entries = sftp.listdir_attr(data_dir)
    except OSError:
        raise EC2Error(f"No output folder yet at {data_dir}")
    runs = [e for e in entries if stat.S_ISDIR(e.st_mode)]
    runs.sort(key=lambda e: (e.st_mtime or 0, e.filename), reverse=True)
    return runs


def list_runs(env: str | None, scraper: str) -> dict:
    """List a scraper's timestamped run folders, newest first."""
    label, data_dir = _scraper_data_dir(scraper)
    cfg = _config(env)
    client = _connect(cfg)
    try:
        sftp = client.open_sftp()
        runs = _run_folders(sftp, data_dir)
    finally:
        client.close()
    return {"env": cfg["env"], "scraper": scraper, "label": label, "host": cfg["host"], "path": data_dir,
            "total": len(runs),
            "runs": [{"name": r.filename, "modified": datetime.fromtimestamp(r.st_mtime or 0, timezone.utc).isoformat(),
                      "latest": i == 0} for i, r in enumerate(runs)]}


def download_run(env: str | None, scraper: str, folder: str | None = None) -> tuple[str, str, dict]:
    """Archive one run folder (the latest when `folder` is empty) as .tar.gz.

    The server runs `tar -czf -` and the output streams straight into a temp file: one round-trip,
    compressed on the server, instead of one SFTP request per chunk of every small file.
    Returns (archive_path, filename, summary). The caller must delete archive_path when done.
    """
    label, data_dir = _scraper_data_dir(scraper)
    cfg = _config(env)
    client = _connect(cfg)
    fd, out_path = tempfile.mkstemp(suffix=".tar.gz")
    os.close(fd)
    try:
        sftp = client.open_sftp()
        runs = _run_folders(sftp, data_dir)
        if not runs:
            raise EC2Error("This scraper has no run folders yet")
        folder = (folder or "").strip()
        if folder:
            if folder not in {r.filename for r in runs}:      # must be a real folder on the server
                raise EC2Error("That run folder no longer exists on the server")
        else:
            folder = runs[0].filename

        _, du_out, _ = client.exec_command(f"du -sb -- {shlex.quote(posixpath.join(data_dir, folder))}")
        size_txt = du_out.read().decode().split()
        if size_txt and size_txt[0].isdigit() and int(size_txt[0]) > MAX_ZIP_BYTES:
            raise EC2Error(f"Folder is over the {MAX_ZIP_BYTES // 1_000_000} MB download limit")

        excludes = " ".join(f"--exclude={shlex.quote(p)}" for p in (*SKIP_DIRS, *SKIP_FILES))
        _, stdout, stderr = client.exec_command(
            f"tar -czf - -C {shlex.quote(data_dir)} {excludes} -- {shlex.quote(folder)}")
        written = 0
        with open(out_path, "wb") as out:
            for chunk in iter(lambda: stdout.read(1 << 20), b""):
                written += len(chunk)
                out.write(chunk)
        if stdout.channel.recv_exit_status() != 0:
            raise EC2Error(f"{cfg['host']}: tar failed: {stderr.read().decode(errors='replace').strip()[:300]}")
        if not written:
            raise EC2Error(f"Run folder '{folder}' is empty")
    except OSError as e:
        os.remove(out_path)
        raise EC2Error(f"{cfg['host']}: could not read files: {e}")
    except BaseException:
        os.remove(out_path)
        raise
    finally:
        client.close()
    return out_path, f"{folder}.tar.gz", {"bytes": written, "folder": folder}
