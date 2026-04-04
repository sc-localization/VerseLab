from enum import Enum
from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .database import get_db
from .models import User, ProjectMember, RoleProject, Project, Task, Annotation, GlobalRole
from .security import get_current_user


class ProjectPermission(str, Enum):
    VIEW = "VIEW"
    ANNOTATE = "ANNOTATE"
    REVIEW = "REVIEW"
    MANAGE = "MANAGE"


PROJECT_ROLE_PERMISSIONS: dict[RoleProject, set[ProjectPermission]] = {
    RoleProject.MANAGER: {
        ProjectPermission.VIEW,
        ProjectPermission.ANNOTATE,
        ProjectPermission.REVIEW,
        ProjectPermission.MANAGE,
    },
    RoleProject.EDITOR: {
        ProjectPermission.VIEW,
        ProjectPermission.ANNOTATE,
    },
}


async def _check_project_membership(
    user: User,
    project_id: int,
    permission: ProjectPermission,
    db: AsyncSession,
) -> None:
    """Core check: ADMIN bypasses, otherwise verify membership + permission."""
    if user.role == GlobalRole.ADMIN:
        return

    result = await db.execute(
        select(ProjectMember).where(
            ProjectMember.user_id == user.id,
            ProjectMember.project_id == project_id,
        )
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=403, detail="Not a member of this project")

    allowed = PROJECT_ROLE_PERMISSIONS.get(member.role, set())
    if permission not in allowed:
        raise HTTPException(status_code=403, detail="Insufficient project permissions")


class RequireAdmin:
    """Platform-level operations: users, invitations, audit, project creation/deletion."""

    async def __call__(
        self,
        user: User = Depends(get_current_user),
    ) -> User:
        if user.role != GlobalRole.ADMIN:
            raise HTTPException(status_code=403, detail="Admin access required")
        return user


class RequireProjectMember:
    """Project endpoints with project_id in path."""

    def __init__(self, permission: ProjectPermission):
        self.permission = permission

    async def __call__(
        self,
        project_id: int,
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        project = await db.get(Project, project_id)
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")
        await _check_project_membership(user, project_id, self.permission, db)
        return user


class RequireProjectMemberViaTask:
    """Endpoints with task_id — resolve project_id via task."""

    def __init__(self, permission: ProjectPermission):
        self.permission = permission

    async def __call__(
        self,
        task_id: int,
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        task = await db.get(Task, task_id)
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        await _check_project_membership(user, task.project_id, self.permission, db)
        return user


class RequireProjectMemberViaAnnotation:
    """Endpoints with annotation_id — resolve via annotation → task → project."""

    def __init__(self, permission: ProjectPermission):
        self.permission = permission

    async def __call__(
        self,
        annotation_id: int,
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        annotation = await db.get(Annotation, annotation_id)
        if not annotation:
            raise HTTPException(status_code=404, detail="Annotation not found")
        task = await db.get(Task, annotation.task_id)
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        await _check_project_membership(user, task.project_id, self.permission, db)
        return user
