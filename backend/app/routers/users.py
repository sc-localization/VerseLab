from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from .. import schemas, models, security, database
from ..permissions import RequireAdmin
from ..models import GlobalRole
from ..middleware.audit import log_audit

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
        role=current_user.role,
    )


@router.patch("/me", response_model=schemas.UserResponse)
async def update_me(
    payload: schemas.UserUpdate,
    background_tasks: BackgroundTasks,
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
        background_tasks.add_task(
            log_audit, current_user.id, "password_change", "user", current_user.id
        )

    await db.commit()
    await db.refresh(current_user)

    return schemas.UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        role=current_user.role,
    )


@router.get("", response_model=list[schemas.UserListItemWithProjects])
async def list_users(
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """List all users with project assignments. Admin only."""
    result = await db.execute(
        select(models.User)
        .options(
            selectinload(models.User.project_assignments)
            .selectinload(models.ProjectMember.project)
        )
        .order_by(models.User.id)
    )
    users = result.scalars().all()
    return [
        schemas.UserListItemWithProjects(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            role=u.role,
            is_active=u.is_active,
            created_at=u.created_at,
            project_assignments=[
                schemas.UserProjectAssignment(
                    project_id=pa.project_id,
                    project_name=pa.project.name,
                    role=pa.role,
                )
                for pa in u.project_assignments
            ],
        )
        for u in users
    ]


@router.patch("/{user_id}/toggle-active")
async def toggle_user_active(
    user_id: int,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """Toggle a user's active status. Admin only. Cannot deactivate self."""
    if user.id == user_id:
        raise HTTPException(400, "Cannot deactivate yourself")

    target = await db.get(models.User, user_id)
    if not target:
        raise HTTPException(404, "User not found")

    target.is_active = not target.is_active
    await db.commit()
    await db.refresh(target)

    background_tasks.add_task(
        log_audit, user.id, "toggle_active", "user", user_id,
        {"is_active": target.is_active, "target_email": target.email},
    )

    return {"id": target.id, "is_active": target.is_active}


@router.patch("/{user_id}/role", response_model=schemas.UserResponse)
async def change_user_role(
    user_id: int,
    payload: schemas.UserRoleUpdate,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """Change a user's global role. Admin only."""
    if user.id == user_id:
        raise HTTPException(400, "Cannot change your own role")

    target = await db.get(models.User, user_id)
    if not target:
        raise HTTPException(404, "User not found")

    # Only ADMIN and USER are valid roles
    if payload.role not in (GlobalRole.ADMIN, GlobalRole.USER):
        raise HTTPException(400, "Invalid role. Must be ADMIN or USER")

    # Cannot change another admin's role
    if target.role == GlobalRole.ADMIN:
        raise HTTPException(403, "Cannot change role of another admin")

    old_role = target.role
    target.role = payload.role
    await db.commit()
    await db.refresh(target)

    background_tasks.add_task(
        log_audit, user.id, "change_role", "user", user_id,
        {"old_role": old_role, "new_role": payload.role, "target_email": target.email},
    )

    return schemas.UserResponse(
        id=target.id,
        email=target.email,
        full_name=target.full_name,
        role=target.role,
    )
