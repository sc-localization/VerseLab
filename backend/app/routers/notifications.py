from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update

from .. import schemas, models, database, security

router = APIRouter()


@router.get("/notifications", response_model=schemas.NotificationListResponse)
async def list_notifications(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    base_filter = [models.Notification.user_id == user.id]

    total = (await db.execute(
        select(func.count()).select_from(models.Notification).where(*base_filter)
    )).scalar() or 0

    unread_count = (await db.execute(
        select(func.count()).select_from(models.Notification).where(
            *base_filter, models.Notification.is_read == False
        )
    )).scalar() or 0

    offset = (page - 1) * page_size
    result = await db.execute(
        select(models.Notification)
        .where(*base_filter)
        .order_by(models.Notification.created_at.desc())
        .offset(offset)
        .limit(page_size)
    )
    notifications = result.scalars().all()

    return schemas.NotificationListResponse(
        items=notifications,
        total=total,
        unread_count=unread_count,
    )


@router.patch("/notifications/{notification_id}/read")
async def mark_read(
    notification_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    notification = await db.get(models.Notification, notification_id)
    if not notification or notification.user_id != user.id:
        raise HTTPException(404, "Notification not found")

    notification.is_read = True
    await db.commit()
    return {"status": "ok"}


@router.patch("/notifications/read-all")
async def mark_all_read(
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    await db.execute(
        update(models.Notification)
        .where(
            models.Notification.user_id == user.id,
            models.Notification.is_read == False,
        )
        .values(is_read=True)
    )
    await db.commit()
    return {"status": "ok"}
