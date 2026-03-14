from sqlalchemy.ext.asyncio import AsyncSession
from ..models import AuditLog
from ..database import AsyncSessionLocal


async def log_audit(
    user_id: int | None,
    action: str,
    resource_type: str,
    resource_id: int | None = None,
    details: dict | None = None,
):
    """Log an audit event. Designed to be called via BackgroundTasks."""
    async with AsyncSessionLocal() as db:
        log = AuditLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details,
        )
        db.add(log)
        await db.commit()
