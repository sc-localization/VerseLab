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
from prometheus_fastapi_instrumentator import Instrumentator

from .routers import auth, projects, tasks, users, annotations, comments, audit, stats, notifications, invitations, glossary, ws

setup_logging()
logger = get_logger("verselab")

limiter = Limiter(key_func=get_remote_address, default_limits=[settings.RATE_LIMIT_DEFAULT])


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("starting_up")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        # Migrate is_admin -> role column
        def _migrate_is_admin(connection):
            from sqlalchemy import inspect, text
            inspector = inspect(connection)
            columns = [c["name"] for c in inspector.get_columns("users")]
            if "is_admin" in columns and "role" not in columns:
                connection.execute(text(
                    "ALTER TABLE users ADD COLUMN role VARCHAR DEFAULT 'USER'"
                ))
                connection.execute(text(
                    "UPDATE users SET role = 'ADMIN' WHERE is_admin = true"
                ))
                connection.execute(text(
                    "ALTER TABLE users DROP COLUMN is_admin"
                ))
            elif "is_admin" in columns and "role" in columns:
                # Both exist (partial migration) - migrate data and drop old
                connection.execute(text(
                    "UPDATE users SET role = 'ADMIN' WHERE is_admin = true AND role = 'USER'"
                ))
                connection.execute(text(
                    "ALTER TABLE users DROP COLUMN is_admin"
                ))

        await conn.run_sync(_migrate_is_admin)

        # Migrate RBAC v2: GlobalRole.MANAGER → USER, RoleProject.MEMBER → EDITOR
        def _migrate_rbac_v2(connection):
            from sqlalchemy import text
            connection.execute(text(
                "UPDATE users SET role = 'USER' WHERE role = 'MANAGER'"
            ))
            connection.execute(text(
                "UPDATE project_members SET role = 'EDITOR' WHERE role = 'MEMBER'"
            ))

        await conn.run_sync(_migrate_rbac_v2)

    yield
    logger.info("shutting_down")


app = FastAPI(
    title="VerseLab API",
    description="Backend for VerseLab",
    version="0.3.0",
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
app.include_router(auth.router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["Users"])
app.include_router(projects.router, prefix="/api/v1/projects", tags=["Projects"])
app.include_router(tasks.router, prefix="/api/v1/tasks", tags=["Tasks"])
app.include_router(annotations.router, prefix="/api/v1", tags=["Annotations"])
app.include_router(comments.router, prefix="/api/v1", tags=["Comments"])
app.include_router(audit.router, prefix="/api/v1", tags=["Audit"])
app.include_router(stats.router, prefix="/api/v1", tags=["Stats"])
app.include_router(notifications.router, prefix="/api/v1", tags=["Notifications"])
app.include_router(invitations.router, prefix="/api/v1", tags=["Invitations"])
app.include_router(glossary.router, prefix="/api/v1", tags=["Glossary"])

# --- Legacy route compatibility (will be removed in future) ---
app.include_router(auth.router, prefix="/auth", tags=["Auth (legacy)"], include_in_schema=False)
app.include_router(users.router, prefix="/users", tags=["Users (legacy)"], include_in_schema=False)
app.include_router(projects.router, prefix="/projects", tags=["Projects (legacy)"], include_in_schema=False)
app.include_router(tasks.router, prefix="/tasks", tags=["Tasks (legacy)"], include_in_schema=False)
app.include_router(annotations.router, prefix="/api", tags=["Annotations (legacy)"], include_in_schema=False)
app.include_router(comments.router, prefix="/api", tags=["Comments (legacy)"], include_in_schema=False)
app.include_router(audit.router, prefix="/api", tags=["Audit (legacy)"], include_in_schema=False)
app.include_router(stats.router, prefix="/api", tags=["Stats (legacy)"], include_in_schema=False)
app.include_router(notifications.router, prefix="/api", tags=["Notifications (legacy)"], include_in_schema=False)
app.include_router(invitations.router, prefix="/api", tags=["Invitations (legacy)"], include_in_schema=False)
app.include_router(glossary.router, prefix="/api", tags=["Glossary (legacy)"], include_in_schema=False)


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
