from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from ..models import AuditLog
from ..database import AsyncSessionLocal

# Overridable session factory for testing
_session_factory: async_sessionmaker | None = None


def set_audit_session_factory(factory: async_sessionmaker | None):
    global _session_factory
    _session_factory = factory


def get_audit_session_factory() -> async_sessionmaker:
    return _session_factory or AsyncSessionLocal


async def log_audit(
    user_id: int | None,
    action: str,
    resource_type: str,
    resource_id: int | None = None,
    details: dict | None = None,
):
    """Log an audit event. Designed to be called via BackgroundTasks."""
    factory = get_audit_session_factory()
    async with factory() as db:
        log = AuditLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details,
        )
        db.add(log)
        await db.commit()
