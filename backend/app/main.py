import os
import time
from collections import defaultdict
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from app.database import init_db
from app.routers import traffic, social, keywords, audience, connectors, audit, settings, summary

# Filesystem paths
ROOT_DIR = Path(__file__).resolve().parent.parent.parent
PUBLIC_DIR = ROOT_DIR / "frontend" / "public"
DOWNLOADS_DIR = ROOT_DIR / "downloads"
LANDING_FILE = ROOT_DIR / "index.html"
APP_DIR = ROOT_DIR / "app"

# Ensure downloads directory exists
DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)
if PUBLIC_DIR.exists():
    (PUBLIC_DIR / "downloads").mkdir(parents=True, exist_ok=True)

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Initialize persistent SQLite database
    init_db()
    yield

app = FastAPI(
    title="Unified Research Tools API",
    description="All-in-one market, competitor, audience, keyword, and site audit intelligence engine.",
    version="1.2.0",
    lifespan=lifespan
)

# CORS: this backend runs on the operator's machine and holds API keys, so
# it must not be callable by arbitrary websites from the browser. Allowed
# origins are the local dev servers, the file:// origin used by Electron /
# Capacitor ("null"), same-origin hosting (no CORS needed), and any extra
# origins the operator explicitly lists in OMNI_CORS_ORIGINS (comma-separated,
# e.g. a deployed web portal origin).
_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "null",
]
_CORS_ORIGINS += [o.strip() for o in os.getenv("OMNI_CORS_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Accept"],
)

# Per-IP fixed-window rate limit on /api/* so a buggy client (or a hostile
# script on the local network) cannot hammer upstream APIs / quotas or spin
# the crawler in a tight loop. In-memory is deliberate: this is a local-first
# single-process app; tune with OMNI_RATE_LIMIT_PER_MIN (default 180/min).
RATE_LIMIT_PER_MIN = int(os.getenv("OMNI_RATE_LIMIT_PER_MIN", "180") or "180")
_rate_windows: dict[str, list] = defaultdict(lambda: [0.0, 0])

@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/") and RATE_LIMIT_PER_MIN > 0:
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        window_start, count = _rate_windows[client_ip]
        if now - window_start >= 60.0:
            window_start, count = now, 0
        count += 1
        _rate_windows[client_ip] = [window_start, count]
        if len(_rate_windows) > 5000:  # bound memory: drop expired windows
            for ip in [k for k, v in _rate_windows.items() if now - v[0] >= 60.0]:
                del _rate_windows[ip]
        if count > RATE_LIMIT_PER_MIN:
            return JSONResponse(
                {"detail": f"Rate limit exceeded ({RATE_LIMIT_PER_MIN} requests/minute). Slow down and retry shortly."},
                status_code=429,
                headers={"Retry-After": "60"},
            )
    return await call_next(request)

app.include_router(traffic.router)
app.include_router(social.router)
app.include_router(keywords.router)
app.include_router(audience.router)
app.include_router(connectors.router)
app.include_router(audit.router)
app.include_router(settings.router)
app.include_router(summary.router)

@app.get("/")
def read_root():
    return {
        "name": "Unified Research Tools API",
        "version": "1.2.0",
        "status": "operational",
        "endpoints": {
            "traffic": "/api/traffic/analyze?domain={domain}",
            "social": "/api/social/analyze?query={channel_or_video}",
            "keywords": "/api/keywords/analyze?q={keyword}",
            "audience": "/api/audience/analyze?topic={topic}",
            "audit": "/api/audit/run?domain={domain}",
            "summary": "/api/summary/generate",
            "connectors": "/api/connectors/summary?domain={domain}",
            "settings": "/api/settings/keys",
            "download_portal": "/portal",
            "landing_page": "/landing",
            "web_portal": "/app/"
        }
    }

@app.get("/health")
def health_check():
    return {"status": "ok", "version": "1.2.0"}

# Clean direct routes for portals and assets
@app.get("/portal", include_in_schema=False)
@app.get("/download", include_in_schema=False)
def serve_download_portal():
    download_html = PUBLIC_DIR / "download.html"
    if download_html.exists():
        return FileResponse(str(download_html), media_type="text/html")
    raise HTTPException(status_code=404, detail="Download portal page not found")

@app.get("/landing", include_in_schema=False)
def serve_landing_page():
    if LANDING_FILE.exists():
        return FileResponse(str(LANDING_FILE), media_type="text/html")
    raise HTTPException(status_code=404, detail="Landing page not found")

@app.get("/web", include_in_schema=False)
def serve_web_portal():
    app_index = APP_DIR / "index.html"
    if app_index.exists():
        return FileResponse(str(app_index), media_type="text/html")
    raise HTTPException(status_code=404, detail="Web application bundle not found")

@app.get("/favicon.svg", include_in_schema=False)
def serve_favicon():
    favicon = PUBLIC_DIR / "favicon.svg"
    if favicon.exists():
        return FileResponse(str(favicon), media_type="image/svg+xml")
    raise HTTPException(status_code=404, detail="Favicon not found")

# Mount web portal application bundle
if APP_DIR.exists():
    app.mount("/app", StaticFiles(directory=str(APP_DIR), html=True), name="app")

# Mount static file directories for downloads and public assets
if PUBLIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(PUBLIC_DIR), html=True), name="static")

if DOWNLOADS_DIR.exists():
    app.mount("/downloads", StaticFiles(directory=str(DOWNLOADS_DIR)), name="downloads")

