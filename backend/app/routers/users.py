from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .. import schemas, models, security, database
from ..permissions import AdminRequired

router = APIRouter()


@router.get("/me", response_model=schemas.UserResponse)
async def read_users_me(
    current_user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    return schemas.UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        is_admin=current_user.is_admin,
    )


@router.patch("/me", response_model=schemas.UserResponse)
async def update_me(
    payload: schemas.UserUpdate,
    current_user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name
    if payload.password is not None:
        from ..config import validate_password, settings
        pw_error = validate_password(payload.password, settings.MIN_PASSWORD_LENGTH)
        if pw_error:
            raise HTTPException(400, pw_error)
        current_user.password_hash = security.get_password_hash(payload.password)

    await db.commit()
    await db.refresh(current_user)

    return schemas.UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        is_admin=current_user.is_admin,
    )


@router.get("/", response_model=list[schemas.UserListItem])
async def list_users(
    user: models.User = Depends(AdminRequired()),
    db: AsyncSession = Depends(database.get_db),
):
    """List all users. Admin only."""
    result = await db.execute(select(models.User).order_by(models.User.id))
    return result.scalars().all()
