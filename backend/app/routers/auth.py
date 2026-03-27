from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status, BackgroundTasks, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Annotated

from .. import schemas, models, security, database
from ..config import settings, validate_password
from ..middleware.audit import log_audit
from ..limiter import limiter

router = APIRouter()


@router.get("/setup-status")
async def setup_status(db: AsyncSession = Depends(database.get_db)):
    """Check if the instance has been set up (first user exists)."""
    result = await db.execute(select(func.count(models.User.id)))
    count = result.scalar()
    return {"is_setup": count > 0}


@router.get("/verify-invitation", response_model=schemas.InvitationVerify)
async def verify_invitation(
    token: str = Query(...),
    db: AsyncSession = Depends(database.get_db),
):
    """Verify if an invitation token is valid and return associated email."""
    result = await db.execute(
        select(models.Invitation).where(models.Invitation.token == token)
    )
    invitation = result.scalar_one_or_none()
    
    if not invitation:
        raise HTTPException(400, "Invalid invitation token")
    if invitation.used_by is not None:
        raise HTTPException(400, "Invitation already used")
    if invitation.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(400, "Invitation expired")
        
    return {"email": invitation.email, "is_valid": True}


@router.post("/setup", response_model=schemas.TokenPairResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def setup(
    request: Request,
    data: schemas.SetupCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(database.get_db),
):
    """First-time setup: creates the admin user. Only works when no users exist yet."""
    result = await db.execute(select(func.count(models.User.id)))
    if result.scalar() > 0:
        raise HTTPException(400, "Instance already set up")

    pw_error = validate_password(data.password, settings.MIN_PASSWORD_LENGTH)
    if pw_error:
        raise HTTPException(400, pw_error)

    user = models.User(
        email=data.email,
        password_hash=security.get_password_hash(data.password),
        full_name=data.full_name,
        role=models.GlobalRole.ADMIN,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    background_tasks.add_task(
        log_audit, user.id, "setup", "user", user.id, {"email": user.email}
    )

    token_data = {"sub": user.email, "id": user.id}
    return {
        "access_token": security.create_access_token(data=token_data),
        "refresh_token": security.create_refresh_token(data=token_data),
        "token_type": "bearer",
    }


@router.post("/register", response_model=schemas.TokenPairResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def register(
    request: Request,
    data: schemas.UserCreateWithToken,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(database.get_db),
):
    """Register via invitation token. Only invited users can register."""
    result = await db.execute(
        select(models.Invitation).where(models.Invitation.token == data.invitation_token)
    )
    invitation = result.scalar_one_or_none()
    if not invitation:
        raise HTTPException(400, "Invalid invitation token")
    if invitation.used_by is not None:
        raise HTTPException(400, "Invitation already used")
    if invitation.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
        raise HTTPException(400, "Invitation expired")
    if invitation.email != data.email:
        raise HTTPException(400, "Email does not match invitation")

    pw_error = validate_password(data.password, settings.MIN_PASSWORD_LENGTH)
    if pw_error:
        raise HTTPException(400, pw_error)

    existing = await db.execute(
        select(models.User).where(models.User.email == data.email)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Email already registered")

    user = models.User(
        email=data.email,
        password_hash=security.get_password_hash(data.password),
        full_name=data.full_name,
    )
    db.add(user)
    await db.flush()

    invitation.used_by = user.id
    await db.commit()

    background_tasks.add_task(
        log_audit, user.id, "register", "user", user.id, {"email": user.email}
    )

    token_data = {"sub": user.email, "id": user.id}
    return {
        "access_token": security.create_access_token(data=token_data),
        "refresh_token": security.create_refresh_token(data=token_data),
        "token_type": "bearer",
    }


@router.post("/login", response_model=schemas.TokenPairResponse)
@limiter.limit(settings.RATE_LIMIT_AUTH)
async def login(
    request: Request,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(database.get_db),
):
    res = await db.execute(
        select(models.User).where(models.User.email == form_data.username)
    )
    user = res.scalar_one_or_none()

    if not user or not security.verify_password(form_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Bad credentials")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")

    background_tasks.add_task(
        log_audit, user.id, "login", "user", user.id
    )

    token_data = {"sub": user.email, "id": user.id}
    return {
        "access_token": security.create_access_token(data=token_data),
        "refresh_token": security.create_refresh_token(data=token_data),
        "token_type": "bearer",
    }


@router.post("/refresh", response_model=schemas.TokenPairResponse)
async def refresh_token(
    data: schemas.RefreshTokenRequest,
    db: AsyncSession = Depends(database.get_db),
):
    """Exchange a refresh token for new access + refresh tokens."""
    payload = security.decode_token(data.refresh_token, expected_type="refresh")
    email = payload.get("sub")
    if not email:
        raise HTTPException(401, "Invalid refresh token")

    result = await db.execute(select(models.User).where(models.User.email == email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(401, "User not found")
    if not user.is_active:
        raise HTTPException(403, "Account is deactivated")

    token_data = {"sub": user.email, "id": user.id}
    return {
        "access_token": security.create_access_token(data=token_data),
        "refresh_token": security.create_refresh_token(data=token_data),
        "token_type": "bearer",
    }
