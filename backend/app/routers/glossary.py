from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from .. import schemas, models, database, security
from ..permissions import RequireProjectMember, ProjectPermission, _check_project_membership
from ..models import GlobalRole

router = APIRouter()


@router.get("/projects/{project_id}/glossary", response_model=list[schemas.GlossaryTermResponse])
async def list_glossary(
    project_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.VIEW)),
):
    result = await db.execute(
        select(models.GlossaryTerm)
        .where(models.GlossaryTerm.project_id == project_id)
        .order_by(models.GlossaryTerm.source_term)
    )
    return result.scalars().all()


@router.post("/projects/{project_id}/glossary", response_model=schemas.GlossaryTermResponse, status_code=201)
async def create_glossary_term(
    project_id: int,
    data: schemas.GlossaryTermCreate,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
):
    existing = await db.execute(
        select(models.GlossaryTerm).where(
            models.GlossaryTerm.project_id == project_id,
            models.GlossaryTerm.source_term == data.source_term,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(400, "Term already exists in glossary")

    term = models.GlossaryTerm(
        project_id=project_id,
        source_term=data.source_term,
        translations=data.translations,
        notes=data.notes,
    )
    db.add(term)
    await db.commit()
    await db.refresh(term)
    return term


@router.patch("/glossary/{term_id}", response_model=schemas.GlossaryTermResponse)
async def update_glossary_term(
    term_id: int,
    data: schemas.GlossaryTermUpdate,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    term = await db.get(models.GlossaryTerm, term_id)
    if not term:
        raise HTTPException(404, "Glossary term not found")

    # Check project membership with MANAGE permission
    await _check_project_membership(user, term.project_id, ProjectPermission.MANAGE, db)

    if data.source_term is not None:
        term.source_term = data.source_term
    if data.translations is not None:
        term.translations = data.translations
    if data.notes is not None:
        term.notes = data.notes

    await db.commit()
    await db.refresh(term)
    return term


@router.delete("/glossary/{term_id}", status_code=204)
async def delete_glossary_term(
    term_id: int,
    db: AsyncSession = Depends(database.get_db),
    user: models.User = Depends(security.get_current_user),
):
    term = await db.get(models.GlossaryTerm, term_id)
    if not term:
        raise HTTPException(404, "Glossary term not found")

    # Check project membership with MANAGE permission
    await _check_project_membership(user, term.project_id, ProjectPermission.MANAGE, db)

    await db.delete(term)
    await db.commit()
