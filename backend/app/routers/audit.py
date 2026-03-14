from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional

from .. import schemas, models, database
from ..permissions import AdminRequired

router = APIRouter()


@router.get("/audit-log", response_model=schemas.AuditLogListResponse)
async def list_audit_logs(
    user: models.User = Depends(AdminRequired()),
    action: Optional[str] = Query(None),
    resource_type: Optional[str] = Query(None),
    user_id: Optional[int] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(database.get_db),
):
    """List audit logs. Admin only. Paginated and filterable."""
    filters = []
    if action:
        filters.append(models.AuditLog.action == action)
    if resource_type:
        filters.append(models.AuditLog.resource_type == resource_type)
    if user_id:
        filters.append(models.AuditLog.user_id == user_id)

    # Count
    count_q = select(func.count()).select_from(models.AuditLog).where(*filters) if filters else select(func.count()).select_from(models.AuditLog)
    total = (await db.execute(count_q)).scalar() or 0

    offset = (page - 1) * page_size
    query = (
        select(models.AuditLog, models.User)
        .outerjoin(models.User, models.AuditLog.user_id == models.User.id)
        .where(*filters) if filters else
        select(models.AuditLog, models.User)
        .outerjoin(models.User, models.AuditLog.user_id == models.User.id)
    )
    query = query.order_by(models.AuditLog.created_at.desc()).offset(offset).limit(page_size)

    result = await db.execute(query)
    rows = result.all()

    items = [
        schemas.AuditLogResponse(
            id=log.id,
            user_id=log.user_id,
            user_email=u.email if u else None,
            action=log.action,
            resource_type=log.resource_type,
            resource_id=log.resource_id,
            details=log.details,
            created_at=log.created_at,
        )
        for log, u in rows
    ]

    return schemas.AuditLogListResponse(items=items, total=total)
