from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from cachetools import TTLCache

from .. import schemas, models, database, security
from ..permissions import RoleChecker
from ..models import RoleProject, AnnotationStatus

router = APIRouter()

# In-memory TTL cache for heavy aggregations (60s TTL, max 128 entries)
_stats_cache: TTLCache = TTLCache(maxsize=128, ttl=60)


@router.get("/projects/{project_id}/stats", response_model=schemas.ProjectStatsResponse)
async def project_stats(
    project_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    cache_key = f"project_stats_{project_id}"
    if cache_key in _stats_cache:
        return _stats_cache[cache_key]

    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    total_tasks = (await db.execute(
        select(func.count()).select_from(models.Task).where(models.Task.project_id == project_id)
    )).scalar() or 0

    # Tasks with at least one annotation
    annotated_tasks = (await db.execute(
        select(func.count(func.distinct(models.Annotation.task_id)))
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(models.Task.project_id == project_id)
    )).scalar() or 0

    approved_tasks = (await db.execute(
        select(func.count(func.distinct(models.Annotation.task_id)))
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == AnnotationStatus.APPROVED,
        )
    )).scalar() or 0

    rejected_tasks = (await db.execute(
        select(func.count(func.distinct(models.Annotation.task_id)))
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == AnnotationStatus.REJECTED,
        )
    )).scalar() or 0

    pending_review = (await db.execute(
        select(func.count())
        .select_from(models.Annotation)
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == AnnotationStatus.SUBMITTED,
        )
    )).scalar() or 0

    total_annotations = (await db.execute(
        select(func.count())
        .select_from(models.Annotation)
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(models.Task.project_id == project_id)
    )).scalar() or 0

    progress = (approved_tasks / total_tasks * 100) if total_tasks > 0 else 0.0
    avg_ann = (total_annotations / total_tasks) if total_tasks > 0 else 0.0

    result = schemas.ProjectStatsResponse(
        total_tasks=total_tasks,
        annotated_tasks=annotated_tasks,
        approved_tasks=approved_tasks,
        rejected_tasks=rejected_tasks,
        pending_review=pending_review,
        progress_percent=round(progress, 1),
        avg_annotations_per_task=round(avg_ann, 2),
    )
    _stats_cache[cache_key] = result
    return result


@router.get("/projects/{project_id}/annotator-stats", response_model=list[schemas.AnnotatorStatsItem])
async def annotator_stats(
    project_id: int,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    cache_key = f"annotator_stats_{project_id}"
    if cache_key in _stats_cache:
        return _stats_cache[cache_key]

    # Get all annotations for this project grouped by user
    query = (
        select(
            models.Annotation.user_id,
            models.User.email,
            models.User.full_name,
            func.count().label("total"),
            func.count().filter(models.Annotation.status == AnnotationStatus.APPROVED).label("approved"),
            func.count().filter(models.Annotation.status == AnnotationStatus.REJECTED).label("rejected"),
            func.count().filter(models.Annotation.status == AnnotationStatus.SUBMITTED).label("pending"),
        )
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .join(models.User, models.Annotation.user_id == models.User.id)
        .where(models.Task.project_id == project_id)
        .group_by(models.Annotation.user_id, models.User.email, models.User.full_name)
        .order_by(func.count().desc())
    )
    result = await db.execute(query)
    rows = result.all()

    items = [
        schemas.AnnotatorStatsItem(
            user_id=row.user_id,
            email=row.email,
            full_name=row.full_name,
            total_annotations=row.total,
            approved=row.approved,
            rejected=row.rejected,
            pending=row.pending,
        )
        for row in rows
    ]
    _stats_cache[cache_key] = items
    return items


@router.get("/projects/{project_id}/stats/timeline")
async def stats_timeline(
    project_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    """Annotation activity over time (daily counts for last 30 days)."""
    from datetime import datetime, timedelta
    from sqlalchemy import cast, Date

    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    since = datetime.utcnow() - timedelta(days=30)
    query = (
        select(
            cast(models.Annotation.created_at, Date).label("date"),
            func.count().label("total"),
            func.count().filter(models.Annotation.status == AnnotationStatus.APPROVED).label("approved"),
            func.count().filter(models.Annotation.status == AnnotationStatus.REJECTED).label("rejected"),
        )
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.created_at >= since,
        )
        .group_by(cast(models.Annotation.created_at, Date))
        .order_by(cast(models.Annotation.created_at, Date))
    )
    result = await db.execute(query)
    rows = result.all()

    return [
        {"date": str(row.date), "total": row.total, "approved": row.approved, "rejected": row.rejected}
        for row in rows
    ]


@router.get("/projects/{project_id}/stats/labels")
async def stats_labels(
    project_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    """Per-label entity counts for NER projects."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    if project.type != "NER":
        return []

    # Get all approved annotations and count entities by label
    query = (
        select(models.Annotation.result)
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == AnnotationStatus.APPROVED,
        )
    )
    result = await db.execute(query)
    annotations = result.scalars().all()

    label_counts: dict[str, int] = {}
    for ann_result in annotations:
        if isinstance(ann_result, list):
            for entity in ann_result:
                if isinstance(entity, dict) and "label" in entity:
                    label = entity["label"]
                    label_counts[label] = label_counts.get(label, 0) + 1

    return [{"label": k, "count": v} for k, v in sorted(label_counts.items(), key=lambda x: -x[1])]


@router.get("/overview-stats", response_model=schemas.OverviewStatsResponse)
async def overview_stats(
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    cache_key = "overview_stats"
    if cache_key in _stats_cache:
        return _stats_cache[cache_key]

    total_users = (await db.execute(select(func.count()).select_from(models.User))).scalar() or 0
    total_projects = (await db.execute(select(func.count()).select_from(models.Project))).scalar() or 0
    total_tasks = (await db.execute(select(func.count()).select_from(models.Task))).scalar() or 0
    total_annotations = (await db.execute(select(func.count()).select_from(models.Annotation))).scalar() or 0

    result = schemas.OverviewStatsResponse(
        total_users=total_users,
        total_projects=total_projects,
        total_tasks=total_tasks,
        total_annotations=total_annotations,
    )
    _stats_cache[cache_key] = result
    return result
