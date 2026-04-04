import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from .. import schemas, models, database, security
from ..permissions import RequireAdmin
from ..middleware.audit import log_audit

router = APIRouter()


@router.post("/invitations", response_model=schemas.InvitationResponse)
async def create_invitation(
    data: schemas.InvitationCreate,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """Create an invitation link for a specific email. Admin only."""
    existing_user = await db.execute(
        select(models.User).where(models.User.email == data.email)
    )
    if existing_user.scalar_one_or_none():
        raise HTTPException(400, "User with this email already exists")

    existing_inv = await db.execute(
        select(models.Invitation).where(
            models.Invitation.email == data.email,
            models.Invitation.used_by.is_(None),
        )
    )
    if existing_inv.scalar_one_or_none():
        raise HTTPException(400, "Pending invitation for this email already exists")

    invitation = models.Invitation(
        email=data.email,
        token=str(uuid.uuid4()),
        expires_at=datetime.now(timezone.utc)+ timedelta(days=7),
    )
    db.add(invitation)
    await db.commit()
    await db.refresh(invitation)

    background_tasks.add_task(
        log_audit, user.id, "create", "invitation", invitation.id,
        {"email": data.email},
    )

    return invitation


@router.get("/invitations", response_model=list[schemas.InvitationResponse])
async def list_invitations(
    status: Optional[str] = Query(None, regex="^(pending|expired|used)$"),
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    query = select(models.Invitation)

    if status == "pending":
        query = query.where(
            models.Invitation.used_by.is_(None),
            models.Invitation.expires_at > func.now(),
        )
    elif status == "expired":
        query = query.where(
            models.Invitation.used_by.is_(None),
            models.Invitation.expires_at <= func.now(),
        )
    elif status == "used":
        query = query.where(models.Invitation.used_by.isnot(None))

    result = await db.execute(query.order_by(models.Invitation.created_at.desc()))
    return result.scalars().all()


@router.post("/invitations/{invitation_id}/regenerate", response_model=schemas.InvitationResponse)
async def regenerate_invitation(
    invitation_id: int,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """Regenerate an expired/pending invitation with a new token and expiry."""
    result = await db.execute(
        select(models.Invitation).where(models.Invitation.id == invitation_id)
    )
    invitation = result.scalar_one_or_none()
    if not invitation:
        raise HTTPException(404, "Invitation not found")
    if invitation.used_by is not None:
        raise HTTPException(400, "Cannot regenerate a used invitation")

    invitation.token = str(uuid.uuid4())
    invitation.expires_at = datetime.now(timezone.utc) + timedelta(days=7)  
    await db.commit()
    await db.refresh(invitation)

    background_tasks.add_task(
        log_audit, user.id, "regenerate", "invitation", invitation.id,
        {"email": invitation.email},
    )

    return invitation


@router.delete("/invitations/{invitation_id}", status_code=204)
async def delete_invitation(
    invitation_id: int,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    result = await db.execute(
        select(models.Invitation).where(models.Invitation.id == invitation_id)
    )
    invitation = result.scalar_one_or_none()
    if not invitation:
        raise HTTPException(404, "Invitation not found")
    if invitation.used_by is not None:
        raise HTTPException(400, "Cannot delete used invitation")
    inv_email = invitation.email
    await db.delete(invitation)
    await db.commit()

    background_tasks.add_task(
        log_audit, user.id, "delete", "invitation", invitation_id,
        {"email": inv_email},
    )
