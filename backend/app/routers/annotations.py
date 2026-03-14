from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import joinedload
from typing import Optional

from .. import schemas, models, database, security
from ..permissions import RoleChecker
from ..security import get_current_user
from ..models import RoleProject, AnnotationStatus

router = APIRouter()


@router.get("/projects/{project_id}/annotations")
async def list_project_annotations(
    project_id: int,
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    base_filter = [models.Task.project_id == project_id]
    if status:
        base_filter.append(models.Annotation.status == status)

    count_q = (
        select(func.count())
        .select_from(models.Annotation)
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .where(*base_filter)
    )
    total = (await db.execute(count_q)).scalar() or 0

    offset = (page - 1) * page_size
    query = (
        select(models.Annotation)
        .join(models.Task, models.Annotation.task_id == models.Task.id)
        .join(models.User, models.Annotation.user_id == models.User.id)
        .where(*base_filter)
        .options(joinedload(models.Annotation.task))
        .offset(offset)
        .limit(page_size)
        .order_by(models.Annotation.updated_at.desc())
    )
    result = await db.execute(query)
    annotations = result.unique().scalars().all()

    user_ids = list({a.user_id for a in annotations})
    users_map = {}
    if user_ids:
        users_q = select(models.User).where(models.User.id.in_(user_ids))
        users_result = await db.execute(users_q)
        for u in users_result.scalars().all():
            users_map[u.id] = u

    items = []
    for a in annotations:
        u = users_map.get(a.user_id)
        items.append(schemas.AnnotationListItem(
            id=a.id,
            task_id=a.task_id,
            user_id=a.user_id,
            user_email=u.email if u else "",
            user_full_name=u.full_name if u else None,
            result=a.result,
            status=a.status,
            review_note=a.review_note,
            is_final=a.is_final,
            created_at=a.created_at,
            updated_at=a.updated_at,
            task_data=a.task.data if a.task else None,
        ))

    return {"items": items, "total": total}


@router.get("/tasks/{task_id}/annotations")
async def list_task_annotations(
    task_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    """Get all annotations for a specific task, with vote counts."""
    task = await db.get(models.Task, task_id)
    if not task:
        raise HTTPException(404, "Task not found")

    query = (
        select(models.Annotation)
        .where(models.Annotation.task_id == task_id)
        .options(joinedload(models.Annotation.votes))
        .order_by(models.Annotation.created_at.desc())
    )
    result = await db.execute(query)
    annotations = result.unique().scalars().all()

    user_ids = list({a.user_id for a in annotations})
    users_map = {}
    if user_ids:
        users_q = select(models.User).where(models.User.id.in_(user_ids))
        users_result = await db.execute(users_q)
        for u in users_result.scalars().all():
            users_map[u.id] = u

    items = []
    for a in annotations:
        u = users_map.get(a.user_id)
        votes_up = sum(1 for v in a.votes if v.value == 1)
        votes_down = sum(1 for v in a.votes if v.value == -1)
        user_vote = next((v.value for v in a.votes if v.user_id == user.id), None)
        items.append({
            "id": a.id,
            "task_id": a.task_id,
            "user_id": a.user_id,
            "user_email": u.email if u else "",
            "user_full_name": u.full_name if u else None,
            "result": a.result,
            "status": a.status,
            "review_note": a.review_note,
            "is_final": a.is_final,
            "created_at": a.created_at.isoformat(),
            "updated_at": a.updated_at.isoformat(),
            "votes_up": votes_up,
            "votes_down": votes_down,
            "user_vote": user_vote,
        })

    return items


@router.get("/projects/{project_id}/translation-memory")
async def translation_memory(
    project_id: int,
    query: str = Query("", min_length=1),
    limit: int = Query(5, ge=1, le=20),
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    """Fuzzy search approved translations for translation memory suggestions."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    # Find approved annotations in this project where the source text is similar
    stmt = (
        select(models.Task, models.Annotation)
        .join(models.Annotation, models.Task.id == models.Annotation.task_id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == AnnotationStatus.APPROVED,
        )
        .order_by(models.Annotation.updated_at.desc())
        .limit(200)  # search window
    )
    result = await db.execute(stmt)
    rows = result.all()

    q_lower = query.lower()
    scored = []
    for task, ann in rows:
        source = task.data.get("source", "") or task.data.get("text", "")
        if not source:
            continue
        source_lower = source.lower()
        # Simple similarity: substring match ratio
        if q_lower in source_lower or source_lower in q_lower:
            score = len(q_lower) / max(len(source_lower), 1)
        else:
            # Word overlap
            q_words = set(q_lower.split())
            s_words = set(source_lower.split())
            overlap = len(q_words & s_words)
            if overlap == 0:
                continue
            score = overlap / max(len(q_words | s_words), 1)
        scored.append({"source": source, "result": ann.result, "score": round(score, 3)})

    scored.sort(key=lambda x: x["score"], reverse=True)
    return scored[:limit]


@router.post("/tasks/{task_id}/annotations", response_model=schemas.AnnotationResponse)
async def create_annotation(
    task_id: int,
    payload: schemas.AnnotationSubmit,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    task = await db.get(models.Task, task_id)
    if not task:
        raise HTTPException(404, "Task not found")

    annotation = models.Annotation(
        task_id=task_id,
        user_id=user.id,
        result=payload.result,
        status=AnnotationStatus.DRAFT,
    )
    db.add(annotation)
    await db.commit()
    await db.refresh(annotation)
    return annotation


@router.post("/annotations/{annotation_id}/submit", response_model=schemas.AnnotationResponse)
async def submit_annotation(
    annotation_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    annotation = await db.get(models.Annotation, annotation_id)
    if not annotation:
        raise HTTPException(404, "Annotation not found")
    if annotation.user_id != user.id:
        raise HTTPException(403, "Can only submit your own annotations")
    if annotation.status != AnnotationStatus.DRAFT:
        raise HTTPException(400, "Only draft annotations can be submitted")

    annotation.status = AnnotationStatus.SUBMITTED
    await db.commit()
    await db.refresh(annotation)
    return annotation


# Valid status transitions
VALID_TRANSITIONS = {
    AnnotationStatus.DRAFT: {AnnotationStatus.SUBMITTED},
    AnnotationStatus.SUBMITTED: {AnnotationStatus.APPROVED, AnnotationStatus.REJECTED},
    AnnotationStatus.REJECTED: {AnnotationStatus.DRAFT},  # Can re-draft after rejection
    AnnotationStatus.APPROVED: set(),  # Terminal state
}


@router.post("/annotations/{annotation_id}/review", response_model=schemas.AnnotationResponse)
async def review_annotation(
    annotation_id: int,
    review: schemas.AnnotationReview,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(get_current_user),
):
    if review.status not in (AnnotationStatus.APPROVED, AnnotationStatus.REJECTED):
        raise HTTPException(400, "Review status must be APPROVED or REJECTED")

    annotation = await db.get(models.Annotation, annotation_id)
    if not annotation:
        raise HTTPException(404, "Annotation not found")

    # Check MANAGER permission via annotation's task's project
    if not user.is_admin:
        task = await db.get(models.Task, annotation.task_id)
        member_res = await db.execute(
            select(models.ProjectMember).where(
                models.ProjectMember.user_id == user.id,
                models.ProjectMember.project_id == task.project_id,
            )
        )
        member = member_res.scalar_one_or_none()
        if not member or member.role != RoleProject.MANAGER:
            raise HTTPException(403, "Requires MANAGER role")

    allowed = VALID_TRANSITIONS.get(annotation.status, set())
    if review.status not in allowed:
        raise HTTPException(
            400,
            f"Cannot transition from {annotation.status} to {review.status}"
        )

    annotation.status = review.status
    if review.status == AnnotationStatus.APPROVED:
        annotation.is_final = True
    if review.review_note is not None:
        annotation.review_note = review.review_note

    status_text = "approved" if review.status == AnnotationStatus.APPROVED else "rejected"
    msg = f"Your annotation #{annotation_id} was {status_text} by {user.full_name or user.email}"
    if review.review_note:
        msg += f": {review.review_note}"
    notification = models.Notification(
        user_id=annotation.user_id,
        type="review",
        title=f"Annotation {status_text}",
        message=msg,
        resource_type="annotation",
        resource_id=annotation_id,
    )
    db.add(notification)

    await db.commit()
    await db.refresh(annotation)
    return annotation


@router.post("/annotations/{annotation_id}/vote", response_model=schemas.VoteResponse)
async def vote_annotation(
    annotation_id: int,
    vote_data: schemas.VoteCreate,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    if vote_data.value not in (1, -1):
        raise HTTPException(400, "Vote value must be +1 or -1")

    annotation = await db.get(models.Annotation, annotation_id)
    if not annotation:
        raise HTTPException(404, "Annotation not found")

    existing = await db.execute(
        select(models.Vote).where(
            models.Vote.user_id == user.id,
            models.Vote.annotation_id == annotation_id,
        )
    )
    vote = existing.scalar_one_or_none()

    if vote:
        vote.value = vote_data.value
    else:
        vote = models.Vote(
            user_id=user.id,
            annotation_id=annotation_id,
            value=vote_data.value,
        )
        db.add(vote)

    await db.flush()

    # Auto-approve: check if upvote threshold met
    task = await db.get(models.Task, annotation.task_id)
    if task:
        project = await db.get(models.Project, task.project_id)
        threshold = (project.config or {}).get("auto_approve_threshold", 0) if project else 0
        if threshold > 0 and annotation.status == AnnotationStatus.SUBMITTED:
            votes_q = await db.execute(
                select(func.sum(models.Vote.value))
                .where(models.Vote.annotation_id == annotation_id)
            )
            net_votes = votes_q.scalar() or 0
            if net_votes >= threshold:
                annotation.status = AnnotationStatus.APPROVED
                annotation.is_final = True

    await db.commit()
    await db.refresh(vote)
    return vote
