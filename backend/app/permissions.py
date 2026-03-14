from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional

from .database import get_db
from .models import User, ProjectMember, RoleProject, Project
from .security import get_current_user

# Role hierarchy: MANAGER > MEMBER
PROJECT_ROLE_HIERARCHY = {
    RoleProject.MANAGER: 2,
    RoleProject.MEMBER: 1,
}


def has_project_role_or_higher(member_role: RoleProject, required_role: RoleProject) -> bool:
    return PROJECT_ROLE_HIERARCHY.get(member_role, 0) >= PROJECT_ROLE_HIERARCHY.get(required_role, 0)


class RoleChecker:
    def __init__(
        self,
        allowed_project_roles: List[RoleProject] | None = None,
    ):
        self.allowed_project_roles = allowed_project_roles or []

    async def __call__(
        self,
        project_id: Optional[int] = None,
        user: User = Depends(get_current_user),
        db: AsyncSession = Depends(get_db),
    ) -> User:
        # Admin bypasses all permission checks
        if user.is_admin:
            return user

        if project_id:
            project_res = await db.execute(
                select(Project).where(Project.id == project_id)
            )
            project = project_res.scalar_one_or_none()
            if not project:
                raise HTTPException(status_code=404, detail="Project not found")

            proj_member_res = await db.execute(
                select(ProjectMember).where(
                    ProjectMember.user_id == user.id,
                    ProjectMember.project_id == project_id,
                )
            )
            proj_member = proj_member_res.scalar_one_or_none()

            if not proj_member:
                raise HTTPException(
                    status_code=403, detail="Not a member of this project"
                )

            if self.allowed_project_roles:
                # Check if user's role is in allowed roles or higher
                has_permission = any(
                    has_project_role_or_higher(proj_member.role, required)
                    for required in self.allowed_project_roles
                )
                if not has_permission:
                    raise HTTPException(
                        status_code=403, detail="Insufficient project permissions"
                    )

        return user


class AdminRequired:
    """Dependency that requires the user to be an admin."""

    async def __call__(
        self,
        user: User = Depends(get_current_user),
    ) -> User:
        if not user.is_admin:
            raise HTTPException(
                status_code=403, detail="Admin access required"
            )
        return user
