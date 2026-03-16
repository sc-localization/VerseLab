from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import json

from .. import schemas, models, database, security
from ..permissions import RequireAdmin, RequireProjectMember, ProjectPermission
from ..models import RoleProject, GlobalRole, ImportStatus
from ..config import settings
from ..middleware.audit import log_audit

router = APIRouter()


# --- CRUD ---


@router.get("", response_model=list[schemas.ProjectListResponse])
async def list_projects(
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    """List projects. Admin sees all; others see only assigned projects.
    Includes caller's project role as my_role."""
    if user.role == GlobalRole.ADMIN:
        result = await db.execute(select(models.Project))
        projects = result.scalars().all()
        # Fetch admin's project roles (they may also be a member)
        memberships = await db.execute(
            select(models.ProjectMember.project_id, models.ProjectMember.role)
            .where(models.ProjectMember.user_id == user.id)
        )
        role_map = {pid: role for pid, role in memberships.all()}
        return [
            schemas.ProjectListResponse(
                **schemas.ProjectResponse.model_validate(p).model_dump(),
                my_role=role_map.get(p.id),
            )
            for p in projects
        ]

    # Non-admin: only projects they're a member of
    result = await db.execute(
        select(models.Project, models.ProjectMember.role)
        .join(models.ProjectMember, models.Project.id == models.ProjectMember.project_id)
        .where(models.ProjectMember.user_id == user.id)
    )
    return [
        schemas.ProjectListResponse(
            **schemas.ProjectResponse.model_validate(p).model_dump(),
            my_role=role,
        )
        for p, role in result.all()
    ]


@router.post("", response_model=schemas.ProjectResponse, status_code=201)
async def create_project(
    data: schemas.ProjectCreate,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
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
    await db.flush()

    await db.commit()
    await db.refresh(project)
    background_tasks.add_task(
        log_audit, user.id, "create", "project", project.id, {"name": project.name}
    )
    return project


@router.get("/{project_id}", response_model=schemas.ProjectResponse)
async def get_project(
    project_id: int,
    user: models.User = Depends(RequireProjectMember(ProjectPermission.VIEW)),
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
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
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
    user: models.User = Depends(RequireAdmin()),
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


# --- MY ROLE ---


@router.get("/{project_id}/my-role", response_model=schemas.ProjectRoleResponse)
async def get_my_project_role(
    project_id: int,
    user: models.User = Depends(security.get_current_user),
    db: AsyncSession = Depends(database.get_db),
):
    """Get the current user's role in a project."""
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    if user.role == GlobalRole.ADMIN:
        return schemas.ProjectRoleResponse(role="ADMIN")

    result = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == user.id,
            models.ProjectMember.project_id == project_id,
        )
    )
    member = result.scalar_one_or_none()
    if not member:
        raise HTTPException(403, "Not a member of this project")

    return schemas.ProjectRoleResponse(role=member.role)


# --- PROJECT MEMBERS ---


@router.get("/{project_id}/members", response_model=list[schemas.ProjectMemberResponse])
async def list_project_members(
    project_id: int,
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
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
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
    db: AsyncSession = Depends(database.get_db),
):
    """Add a user to a project with a role."""
    # Only ADMIN can assign MANAGER role
    if data.role == RoleProject.MANAGER and user.role != GlobalRole.ADMIN:
        raise HTTPException(403, "Only admin can assign MANAGER role")

    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    target_user = await db.get(models.User, data.user_id)
    if not target_user:
        raise HTTPException(400, "User not found")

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
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
    db: AsyncSession = Depends(database.get_db),
):
    """Update a project member's role."""
    # Anti-self-modification
    if user.id == user_id:
        raise HTTPException(403, "Cannot change your own project role")

    # Only ADMIN can assign MANAGER role
    if data.role == RoleProject.MANAGER and user.role != GlobalRole.ADMIN:
        raise HTTPException(403, "Only admin can assign MANAGER role")

    result = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == user_id,
            models.ProjectMember.project_id == project_id,
        )
    )
    pm = result.scalar_one_or_none()
    if not pm:
        raise HTTPException(404, "Project member not found")

    # Only ADMIN can modify another MANAGER's role
    if pm.role == RoleProject.MANAGER and user.role != GlobalRole.ADMIN:
        raise HTTPException(403, "Only admin can modify another MANAGER's role")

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
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
    db: AsyncSession = Depends(database.get_db),
):
    # Anti-self-removal
    if user.id == user_id:
        raise HTTPException(400, "Cannot remove yourself from a project")

    result = await db.execute(
        select(models.ProjectMember).where(
            models.ProjectMember.user_id == user_id,
            models.ProjectMember.project_id == project_id,
        )
    )
    pm = result.scalar_one_or_none()
    if not pm:
        raise HTTPException(404, "Project member not found")

    # Only ADMIN can remove a MANAGER from the project
    if pm.role == RoleProject.MANAGER and user.role != GlobalRole.ADMIN:
        raise HTTPException(403, "Only admin can remove a MANAGER from the project")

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
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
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


# --- Helper: process import data ---
def _parse_import_file(content: bytes, project_type: str, project_id: int) -> list[models.Task]:
    """Parse file content and return Task objects."""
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

    tasks_to_add = []

    if project_type == "NER":
        text_content = _decode(content)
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

    elif project_type == "TRANSLATION":
        text_content = _decode(content)
        for key, value in _parse_ini_lines(text_content):
            tasks_to_add.append(
                models.Task(
                    project_id=project_id,
                    data={"source": value, "key": key},
                )
            )

    return tasks_to_add


# --- IMPORT DATA ---
@router.post("/{project_id}/import", status_code=201)
async def import_data(
    project_id: int,
    background_tasks: BackgroundTasks,
    replace: bool = False,
    file: UploadFile = File(...),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
    db: AsyncSession = Depends(database.get_db),
):
    project = await db.get(models.Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")

    # File upload validation
    allowed_types = {
        "application/json", "text/plain", "text/csv",
        "application/octet-stream",
    }
    if file.content_type and file.content_type not in allowed_types:
        raise HTTPException(400, f"Unsupported file type: {file.content_type}")

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    content = await file.read()
    if len(content) > max_bytes:
        raise HTTPException(400, f"File too large. Maximum size is {settings.MAX_UPLOAD_SIZE_MB}MB")

    # Non-admin MANAGER creates a pending import for admin approval
    if user.role != GlobalRole.ADMIN:
        try:
            tasks = _parse_import_file(content, project.type, project_id)
            task_count = len(tasks)
        except Exception as e:
            raise HTTPException(400, f"Failed to parse file: {str(e)}")

        pending = models.PendingImport(
            project_id=project_id,
            uploaded_by=user.id,
            filename=file.filename or "unknown",
            file_data=content,
            replace_existing=replace,
            status=ImportStatus.PENDING,
            task_count=task_count,
        )
        db.add(pending)
        await db.commit()
        await db.refresh(pending)

        background_tasks.add_task(
            log_audit, user.id, "import_pending", "project", project_id,
            {"count": task_count, "filename": file.filename, "pending_import_id": pending.id},
        )
        return {"status": "pending_approval", "count": task_count, "pending_import_id": pending.id}

    # Admin imports directly
    if replace:
        from sqlalchemy import delete as sa_delete
        await db.execute(
            sa_delete(models.Task).where(models.Task.project_id == project_id)
        )

    try:
        tasks_to_add = _parse_import_file(content, project.type, project_id)
    except Exception as e:
        raise HTTPException(400, f"Failed to parse file: {str(e)}")

    db.add_all(tasks_to_add)
    await db.commit()
    background_tasks.add_task(
        log_audit, user.id, "import", "project", project_id,
        {"count": len(tasks_to_add), "filename": file.filename, "replace": replace},
    )
    return {"status": "success", "count": len(tasks_to_add)}


# --- PENDING IMPORTS ---

@router.get("/pending-imports", response_model=list[schemas.PendingImportResponse])
async def list_pending_imports(
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """List all pending imports. Admin only."""
    result = await db.execute(
        select(models.PendingImport, models.User, models.Project)
        .join(models.User, models.PendingImport.uploaded_by == models.User.id)
        .join(models.Project, models.PendingImport.project_id == models.Project.id)
        .where(models.PendingImport.status == ImportStatus.PENDING)
        .order_by(models.PendingImport.created_at.desc())
    )
    rows = result.all()
    return [
        schemas.PendingImportResponse(
            id=pi.id,
            project_id=pi.project_id,
            project_name=proj.name,
            uploaded_by=pi.uploaded_by,
            uploader_email=u.email,
            filename=pi.filename,
            replace_existing=pi.replace_existing,
            status=pi.status,
            task_count=pi.task_count,
            review_note=pi.review_note,
            created_at=pi.created_at,
        )
        for pi, u, proj in rows
    ]


@router.post("/pending-imports/{import_id}/review")
async def review_pending_import(
    import_id: int,
    review: schemas.PendingImportReview,
    background_tasks: BackgroundTasks,
    user: models.User = Depends(RequireAdmin()),
    db: AsyncSession = Depends(database.get_db),
):
    """Approve or reject a pending import. Admin only."""
    pending = await db.get(models.PendingImport, import_id)
    if not pending:
        raise HTTPException(404, "Pending import not found")
    if pending.status != ImportStatus.PENDING:
        raise HTTPException(400, "Import already reviewed")

    if review.status not in (ImportStatus.APPROVED, ImportStatus.REJECTED):
        raise HTTPException(400, "Status must be APPROVED or REJECTED")

    pending.status = review.status
    pending.reviewed_by = user.id
    pending.review_note = review.review_note

    if review.status == ImportStatus.APPROVED:
        project = await db.get(models.Project, pending.project_id)
        if not project:
            raise HTTPException(404, "Project not found")

        if pending.replace_existing:
            from sqlalchemy import delete as sa_delete
            await db.execute(
                sa_delete(models.Task).where(models.Task.project_id == pending.project_id)
            )

        try:
            tasks_to_add = _parse_import_file(pending.file_data, project.type, pending.project_id)
        except Exception as e:
            raise HTTPException(400, f"Failed to parse file: {str(e)}")

        db.add_all(tasks_to_add)
        pending.task_count = len(tasks_to_add)

        background_tasks.add_task(
            log_audit, user.id, "import_approved", "project", pending.project_id,
            {"count": len(tasks_to_add), "filename": pending.filename, "pending_import_id": pending.id},
        )
    else:
        background_tasks.add_task(
            log_audit, user.id, "import_rejected", "project", pending.project_id,
            {"filename": pending.filename, "pending_import_id": pending.id, "reason": review.review_note},
        )

    await db.commit()
    return {"status": review.status, "task_count": pending.task_count}


# --- EXPORT DATA (VERSEBRIDGE FORMAT) ---
@router.get("/{project_id}/export")
async def export_data(
    project_id: int,
    background_tasks: BackgroundTasks,
    format: str = "json",
    language: str = Query("en", description="Target language code for translation export"),
    user: models.User = Depends(RequireProjectMember(ProjectPermission.MANAGE)),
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
