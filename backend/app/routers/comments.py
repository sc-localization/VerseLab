from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .. import schemas, models, database, security
from ..permissions import RequireProjectMemberViaAnnotation, ProjectPermission

router = APIRouter()


@router.post("/annotations/{annotation_id}/comments", response_model=schemas.CommentResponse, status_code=201)
async def create_comment(
    annotation_id: int,
    payload: schemas.CommentCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMemberViaAnnotation(ProjectPermission.ANNOTATE)),
):
    annotation = await db.get(models.Annotation, annotation_id)
    if not annotation:
        raise HTTPException(404, "Annotation not found")

    if payload.parent_id:
        parent = await db.get(models.Comment, payload.parent_id)
        if not parent or parent.annotation_id != annotation_id:
            raise HTTPException(400, "Invalid parent comment")

    comment = models.Comment(
        annotation_id=annotation_id,
        user_id=user.id,
        text=payload.text,
        parent_id=payload.parent_id,
    )
    db.add(comment)

    # Create notification for annotation owner
    if annotation.user_id != user.id:
        notification = models.Notification(
            user_id=annotation.user_id,
            type="comment",
            title="New comment on your annotation",
            message=f"{user.full_name or user.email} commented on annotation #{annotation_id}",
            resource_type="annotation",
            resource_id=annotation_id,
        )
        db.add(notification)

    await db.commit()
    await db.refresh(comment)

    return schemas.CommentResponse(
        id=comment.id,
        annotation_id=comment.annotation_id,
        user_id=comment.user_id,
        user_email=user.email,
        user_full_name=user.full_name,
        text=comment.text,
        parent_id=comment.parent_id,
        created_at=comment.created_at,
    )


@router.get("/annotations/{annotation_id}/comments", response_model=list[schemas.CommentResponse])
async def list_comments(
    annotation_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMemberViaAnnotation(ProjectPermission.VIEW)),
):
    annotation = await db.get(models.Annotation, annotation_id)
    if not annotation:
        raise HTTPException(404, "Annotation not found")

    result = await db.execute(
        select(models.Comment, models.User)
        .join(models.User, models.Comment.user_id == models.User.id)
        .where(models.Comment.annotation_id == annotation_id)
        .order_by(models.Comment.created_at)
    )
    rows = result.all()

    return [
        schemas.CommentResponse(
            id=c.id,
            annotation_id=c.annotation_id,
            user_id=c.user_id,
            user_email=u.email,
            user_full_name=u.full_name,
            text=c.text,
            parent_id=c.parent_id,
            created_at=c.created_at,
        )
        for c, u in rows
    ]
