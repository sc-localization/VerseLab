from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from .config import settings
from .database import engine, Base
from .exceptions import AppError, app_error_handler
from .logging_config import setup_logging, get_logger
from .limiter import limiter
from prometheus_fastapi_instrumentator import Instrumentator

from .routers import auth, projects, tasks, users, annotations, comments, audit, stats, notifications, invitations, glossary, ws

setup_logging()
logger = get_logger("verselab")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("starting_up")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    yield
    logger.info("shutting_down")


app = FastAPI(
    title="VerseLab API",
    description="Backend for VerseLab",
    version="0.1.0",
    lifespan=lifespan,
    redirect_slashes=False,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_exception_handler(AppError, app_error_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS or [],
    allow_origin_regex=settings.CORS_ORIGIN_REGEX if not settings.CORS_ORIGINS else None,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# --- API v1 routes ---
app.include_router(auth.router, prefix=f"{settings.API_V1_STR}/auth", tags=["Auth"])
app.include_router(users.router, prefix=f"{settings.API_V1_STR}/users", tags=["Users"])
app.include_router(projects.router, prefix=f"{settings.API_V1_STR}/projects", tags=["Projects"])
app.include_router(tasks.router, prefix=f"{settings.API_V1_STR}/tasks", tags=["Tasks"])
app.include_router(annotations.router, prefix=settings.API_V1_STR, tags=["Annotations"])
app.include_router(comments.router, prefix=settings.API_V1_STR, tags=["Comments"])
app.include_router(audit.router, prefix=settings.API_V1_STR, tags=["Audit"])
app.include_router(stats.router, prefix=settings.API_V1_STR, tags=["Stats"])
app.include_router(notifications.router, prefix=settings.API_V1_STR, tags=["Notifications"])
app.include_router(invitations.router, prefix=settings.API_V1_STR, tags=["Invitations"])
app.include_router(glossary.router, prefix=settings.API_V1_STR, tags=["Glossary"])




# WebSocket (no prefix versioning)
app.include_router(ws.router, tags=["WebSocket"])


# --- Prometheus metrics ---
Instrumentator().instrument(app).expose(app, endpoint="/metrics", include_in_schema=False)


@app.get("/")
async def root():
    return {"message": "VerseLab API is running"}


@app.get("/health")
async def health():
    return {"status": "ok", "version": "0.3.0"}
