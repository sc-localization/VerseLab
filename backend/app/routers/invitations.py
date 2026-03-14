import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .. import schemas, models, database, security
from ..permissions import AdminRequired

router = APIRouter()


@router.post("/invitations", response_model=schemas.InvitationResponse)
async def create_invitation(
    data: schemas.InvitationCreate,
    user: models.User = Depends(AdminRequired()),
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
        expires_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.add(invitation)
    await db.commit()
    await db.refresh(invitation)
    return invitation


@router.get("/invitations", response_model=list[schemas.InvitationResponse])
async def list_invitations(
    user: models.User = Depends(AdminRequired()),
    db: AsyncSession = Depends(database.get_db),
):
    result = await db.execute(
        select(models.Invitation).order_by(models.Invitation.created_at.desc())
    )
    return result.scalars().all()


@router.delete("/invitations/{invitation_id}", status_code=204)
async def delete_invitation(
    invitation_id: int,
    user: models.User = Depends(AdminRequired()),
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
    await db.delete(invitation)
    await db.commit()
