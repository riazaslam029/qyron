from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import assistant, auth, dashboard, demo, incidents, logs, ml, reports, settings as settings_api
from app.core.config import get_settings
from app.core.database import check_db_connection, init_db
from app.core.exceptions import register_exception_handlers
from app.core.logging_config import setup_logging
from app.core.rate_limit import RateLimitMiddleware

cfg = get_settings()
setup_logging(cfg.debug)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=cfg.app_name,
    version=cfg.app_version,
    description="QYRON — Autonomous System Intelligence. Observe. Reason. Act.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cfg.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RateLimitMiddleware, requests_per_minute=cfg.rate_limit_requests_per_minute)
register_exception_handlers(app)

app.include_router(auth.router)
app.include_router(logs.router)
app.include_router(ml.router)
app.include_router(incidents.router)
app.include_router(dashboard.router)
app.include_router(assistant.router)
app.include_router(reports.router)
app.include_router(demo.router)
app.include_router(settings_api.router)


@app.get("/health", tags=["Health"])
def health_check():
    db_ok = check_db_connection()
    return {
        "status": "ok" if db_ok else "degraded",
        "database_connected": db_ok,
        "gemini_configured": cfg.gemini_configured,
        "version": cfg.app_version,
    }
