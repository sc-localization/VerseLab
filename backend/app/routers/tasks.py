from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func
from sqlalchemy.orm import selectinload

from .. import schemas, models, database, security
from ..permissions import RequireProjectMember, ProjectPermission
from ..models import AnnotationStatus

router = APIRouter()


@router.get("/projects/{project_id}/tasks", response_model=schemas.TaskListResponse)
async def list_project_tasks(
    project_id: int,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.VIEW)),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    offset = (page - 1) * page_size

    # Count total
    count_q = select(func.count()).select_from(models.Task).where(
        models.Task.project_id == project_id
    )
    total = (await db.execute(count_q)).scalar() or 0

    # Fetch tasks with annotation stats
    query = (
        select(models.Task)
        .where(models.Task.project_id == project_id)
        .options(selectinload(models.Task.annotations))
        .offset(offset)
        .limit(page_size)
        .order_by(models.Task.id)
    )
    result = await db.execute(query)
    tasks = result.scalars().all()

    items = []
    for t in tasks:
        items.append(schemas.TaskListItem(
            id=t.id,
            data=t.data,
            project_id=t.project_id,
            annotation_count=len(t.annotations),
            has_final=any(a.is_final for a in t.annotations),
        ))

    return schemas.TaskListResponse(items=items, total=total)


@router.get("/projects/{project_id}/next-task")
async def get_next_task(
    project_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.ANNOTATE)),
):
    # Find a task without an annotation from the current user
    subq = select(models.Annotation.task_id).where(models.Annotation.user_id == user.id)

    query = (
        select(models.Task)
        .where(models.Task.project_id == project_id, models.Task.id.not_in(subq))
        .limit(1)
    )

    result = await db.execute(query)
    task = result.scalar_one_or_none()

    if not task:
        return None

    return {"id": task.id, "data": task.data, "project_id": project_id}
