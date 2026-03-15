from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import json

from .. import schemas, models, database, security
from ..permissions import RoleChecker, AdminRequired
from ..models import RoleProject
from ..config import settings
from ..middleware.audit import log_audit

router = APIRouter()


# --- CRUD ---


@router.get("", response_model=list[schemas.ProjectResponse])
async def list_projects(
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    """List projects. Admin sees all; others see only assigned projects."""
    if user.is_admin:
        result = await db.execute(select(models.Project))
        return result.scalars().all()

    # Non-admin: only projects they're a member of
    result = await db.execute(
        select(models.Project)
        .join(models.ProjectMember, models.Project.id == models.ProjectMember.project_id)
        .where(models.ProjectMember.user_id == user.id)
    )
    return result.scalars().all()


@router.post("", response_model=schemas.ProjectResponse, status_code=201)
async def create_project(
    data: schemas.ProjectCreate,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(AdminRequired()),
    db: AsyncSession = Depends(database.get_db),
):
    """Create a project. Admin only."""
    project = models.Project(
        name=data.name,
        type=data.type,
        created_by=user.id,
        config=data.config or {},
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    background_tasks.add_task(
        log_audit, user.id, "create", "project", project.id, {"name": project.name}
    )
    return project


@router.get("/{project_id}", response_model=schemas.ProjectResponse)
async def get_project(
    project_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    return project


@router.patch("/{project_id}")
async def update_project(
    project_id: int,
    data: schemas.ProjectUpdate,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    if data.name is not None:
        project.name = data.name
    if data.config is not None:
        project.config = data.config
    await db.commit()
    await db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=204)
async def delete_project(
    project_id: int,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(AdminRequired()),
    db: AsyncSession = Depends(database.get_db),
):
    """Delete a project and all its tasks/annotations. Admin only."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    project_name = project.name
    await db.delete(project)
    await db.commit()
    background_tasks.add_task(
        log_audit, user.id, "delete", "project", project_id, {"name": project_name}
    )


# --- PROJECT MEMBERS ---


@router.get("/{project_id}/members", response_model=list[schemas.ProjectMemberResponse])
async def list_project_members(
    project_id: int,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    result = await db.execute(
        select(models.ProjectMember, models.User)
        .join(models.User, models.ProjectMember.user_id == models.User.id)
        .where(models.ProjectMember.project_id == project_id)
    )
    rows = result.all()
    return [
        schemas.ProjectMemberResponse(
            user_id=pm.user_id,
            email=u.email,
            full_name=u.full_name,
            role=pm.role,
        )
        for pm, u in rows
    ]


@router.post("/{project_id}/members", response_model=schemas.ProjectMemberResponse, status_code=201)
async def add_project_member(
    project_id: int,
    data: schemas.ProjectMemberAdd,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    """Add a user to a project with a role."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    # Check target user exists
    target_user = await db.get(models.User, data.user_id)
    if not target_user:
        raise HTTPException(400, "User not found")

    # Check not already in project
    existing = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == data.user_id,
            models.ProjectMember.project_id == project_id,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(400, "User already in this project")

    pm = models.ProjectMember(
        user_id=data.user_id,
        project_id=project_id,
        role=data.role,
    )
    db.add(pm)
    await db.commit()

    background_tasks.add_task(
        log_audit, user.id, "add_member", "project", project_id,
        {"target_user_id": data.user_id, "target_email": target_user.email, "role": data.role.value},
    )

    return schemas.ProjectMemberResponse(
        user_id=data.user_id,
        email=target_user.email,
        full_name=target_user.full_name,
        role=pm.role,
    )


@router.patch("/{project_id}/members/{user_id}", response_model=schemas.ProjectMemberResponse)
async def update_project_member(
    project_id: int,
    user_id: int,
    data: schemas.ProjectMemberUpdate,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    """Update a project member's role."""
    result = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == user_id,
            models.ProjectMember.project_id == project_id,
        )
    )
    pm = result.scalar_one_or_none()
    if not pm:
        raise HTTPException(404, "Project member not found")
    old_role = pm.role
    pm.role = data.role
    await db.commit()

    target_user = await db.get(models.User, user_id)
    background_tasks.add_task(
        log_audit, user.id, "update_member_role", "project", project_id,
        {"target_user_id": user_id, "target_email": target_user.email if target_user else None, "old_role": old_role, "new_role": data.role.value},
    )

    return schemas.ProjectMemberResponse(
        user_id=pm.user_id,
        email=target_user.email if target_user else "",
        full_name=target_user.full_name if target_user else None,
        role=pm.role,
    )


@router.delete("/{project_id}/members/{user_id}", status_code=204)
async def remove_project_member(
    project_id: int,
    user_id: int,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    result = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == user_id,
            models.ProjectMember.project_id == project_id,
        )
    )
    pm = result.scalar_one_or_none()
    if not pm:
        raise HTTPException(404, "Project member not found")
    await db.delete(pm)
    await db.commit()
    background_tasks.add_task(
        log_audit, user.id, "remove_member", "project", project_id,
        {"target_user_id": user_id},
    )


# --- IMPORT PREVIEW ---
@router.post("/{project_id}/import-preview")
async def import_preview(
    project_id: int,
    file: UploadFile = File(...),
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    """Preview import without committing: returns count, sample tasks, and entities count."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    content = await file.read()
    if len(content) > max_bytes:
        raise HTTPException(400, f"File too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB}MB")

    def _decode(raw: bytes) -> str:
        try:
            return raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            return raw.decode("latin-1")

    def _parse_ini_lines(text: str) -> list[tuple[str, str]]:
        pairs = []
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith(";") or line.startswith("["):
                continue
            if "=" in line:
                key, value = line.split("=", 1)
                pairs.append((key.strip(), value.strip()))
        return pairs

    tasks_preview = []
    entities_count = 0
    try:
        if project.type == "NER":
            text_content = _decode(content)
            try:
                data = json.loads(text_content)
                if not isinstance(data, list):
                    raise ValueError("Expected list")
                for item in data:
                    entities = item.get("entities", [])
                    entities_count += len(entities)
                    tasks_preview.append({
                        "text": (item.get("text", ""))[:100],
                        "id": item.get("id"),
                        "entities_count": len(entities),
                    })
            except (json.JSONDecodeError, ValueError):
                pairs = _parse_ini_lines(text_content)
                for key, value in pairs:
                    tasks_preview.append({"text": value[:100], "id": key, "entities_count": 0})
        elif project.type == "TRANSLATION":
            text_content = _decode(content)
            for key, value in _parse_ini_lines(text_content):
                tasks_preview.append({"text": value[:100], "key": key})
    except Exception as e:
        raise HTTPException(400, f"Failed to parse file: {str(e)}")

    total = len(tasks_preview)
    with_entities = sum(1 for t in tasks_preview if t.get("entities_count", 0) > 0)

    return {
        "total_tasks": total,
        "with_entities": with_entities,
        "entities_count": entities_count,
        "sample": tasks_preview[:10],
        "filename": file.filename,
    }


# --- IMPORT DATA ---
@router.post("/{project_id}/import", status_code=201)
async def import_data(
    project_id: int,
    background_tasks: BackgroundTasks,
    replace: bool = False,
    file: UploadFile = File(...),
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    # File upload validation
    allowed_types = {
        "application/json", "text/plain", "text/csv",
        "application/octet-stream",  # common for .ini files
    }
    if file.content_type and file.content_type not in allowed_types:
        raise HTTPException(400, f"Unsupported file type: {file.content_type}")

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    content = await file.read()
    if len(content) > max_bytes:
        raise HTTPException(400, f"File too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB}MB")

    if replace:
        from sqlalchemy import delete as sa_delete
        await db.execute(
            sa_delete(models.Task).where(models.Task.project_id == project_id)
        )
    tasks_to_add = []

    def _decode(raw: bytes) -> str:
        """Decode with utf-8-sig first, fallback to latin-1."""
        try:
            return raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            return raw.decode("latin-1")

    def _parse_ini_lines(text: str) -> list[tuple[str, str]]:
        """Parse INI key=value pairs, matching VerseBridge logic."""
        pairs = []
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith(";") or line.startswith("["):
                continue
            if "=" in line:
                key, value = line.split("=", 1)
                pairs.append((key.strip(), value.strip()))
        return pairs

    try:
        if project.type == "NER":
            text_content = _decode(content)
            # Try JSON first
            try:
                data = json.loads(text_content)
                if not isinstance(data, list):
                    raise ValueError("Expected list of objects")
                for item in data:
                    tasks_to_add.append(
                        models.Task(
                            project_id=project_id,
                            data={"text": item.get("text"), "original_id": item.get("id")},
                        )
                    )
            except (json.JSONDecodeError, ValueError):
                # Fallback: parse as INI — each value becomes a text to annotate
                pairs = _parse_ini_lines(text_content)
                if not pairs:
                    raise ValueError("File is neither valid JSON nor INI")
                for key, value in pairs:
                    tasks_to_add.append(
                        models.Task(
                            project_id=project_id,
                            data={"text": value, "original_id": key},
                        )
                    )

        elif project.type == "TRANSLATION":
            text_content = _decode(content)
            for key, value in _parse_ini_lines(text_content):
                tasks_to_add.append(
                    models.Task(
                        project_id=project_id,
                        data={"source": value, "key": key},
                    )
                )
    except Exception as e:
        raise HTTPException(400, f"Failed to parse file: {str(e)}")

    db.add_all(tasks_to_add)
    await db.commit()
    background_tasks.add_task(
        log_audit, user.id, "import", "project", project_id,
        {"count": len(tasks_to_add), "filename": file.filename, "replace": replace},
    )
    return {"status": "success", "count": len(tasks_to_add)}


# --- EXPORT DATA (VERSEBRIDGE FORMAT) ---
@router.get("/{project_id}/export")
async def export_data(
    project_id: int,
    background_tasks: BackgroundTasks,
    format: str = "json",
    language: str = Query("en", description="Target language code for translation export"),
    user: models.User = Depends(
        RoleChecker(allowed_project_roles=[RoleProject.MANAGER])
    ),
    db: AsyncSession = Depends(database.get_db),
):
    stmt = (
        select(models.Task, models.Annotation)
        .join(models.Annotation, models.Task.id == models.Annotation.task_id)
        .where(
            models.Task.project_id == project_id,
            models.Annotation.status == models.AnnotationStatus.APPROVED,
        )
    )
    results = await db.execute(stmt)
    rows = results.all()

    project = await db.get(models.Project, project_id)

    if project.type == "NER":
        export_list = []
        for task, ann in rows:
            export_list.append(
                {
                    "id": task.data.get("original_id"),
                    "text": task.data.get("text"),
                    "entities": ann.result,
                }
            )

        file_content = json.dumps(export_list, ensure_ascii=False, indent=2)
        background_tasks.add_task(
            log_audit, user.id, "export", "project", project_id,
            {"format": "json", "count": len(export_list)},
        )
        return Response(
            content=file_content,
            media_type="application/json",
            headers={"Content-Disposition": "attachment; filename=ner_export.json"},
        )

    elif project.type == "TRANSLATION":
        lines = []
        for task, ann in rows:
            key = task.data.get("key")
            target_text = ann.result.get(language, "")
            if key and target_text:
                lines.append(f"{key}={target_text}")

        file_content = "\n".join(lines)
        background_tasks.add_task(
            log_audit, user.id, "export", "project", project_id,
            {"format": "ini", "language": language, "count": len(lines)},
        )
        return Response(
            content=file_content,
            media_type="text/plain",
            headers={
                "Content-Disposition": "attachment; filename=translation_export.ini"
            },
        )
