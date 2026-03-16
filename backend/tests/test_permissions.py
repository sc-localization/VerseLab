"""Tests for RBAC v2: ADMIN/USER global roles, MANAGER/EDITOR project roles."""
import io
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from tests.conftest import auth_headers
from app import models


# ===== Platform-level access =====


@pytest.mark.asyncio
async def test_admin_can_create_project(client: AsyncClient, admin_user):
    res = await client.post("/api/v1/projects", json={
        "name": "Admin Project", "type": "NER",
    }, headers=auth_headers(admin_user))
    assert res.status_code == 201


@pytest.mark.asyncio
async def test_user_cannot_create_project(client: AsyncClient, member_user):
    res = await client.post("/api/v1/projects", json={
        "name": "User Project", "type": "NER",
    }, headers=auth_headers(member_user))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_user_cannot_delete_project(client: AsyncClient, member_user, ner_project):
    res = await client.delete(
        f"/api/v1/projects/{ner_project.id}",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_delete_project(client: AsyncClient, admin_user, ner_project):
    res = await client.delete(
        f"/api/v1/projects/{ner_project.id}",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 204


# ===== User without membership cannot access project =====


@pytest.mark.asyncio
async def test_non_member_cannot_view_project(client: AsyncClient, member_user, ner_project):
    """USER without membership cannot view project."""
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_non_member_cannot_view_tasks(client: AsyncClient, member_user, ner_project):
    res = await client.get(
        f"/api/v1/tasks/projects/{ner_project.id}/tasks",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_non_member_cannot_view_annotations(client: AsyncClient, member_user, ner_project):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/annotations",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_non_member_cannot_view_stats(client: AsyncClient, member_user, ner_project):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/stats",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_non_member_cannot_view_glossary(client: AsyncClient, member_user, ner_project):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/glossary",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


# ===== EDITOR can view and annotate =====


@pytest.mark.asyncio
async def test_editor_can_view_project(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_editor_can_view_tasks(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.get(
        f"/api/v1/tasks/projects/{ner_project.id}/tasks",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_editor_can_annotate(client: AsyncClient, member_user, ner_task, project_editor):
    res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_editor_can_vote(client: AsyncClient, admin_user, member_user, ner_task, project_editor):
    # Create annotation as admin
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": 1},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_editor_can_comment(client: AsyncClient, admin_user, member_user, ner_task, project_editor):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/comments",
        json={"text": "Test comment"},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 201


# ===== EDITOR cannot do manager-level things =====


@pytest.mark.asyncio
async def test_editor_cannot_review(client: AsyncClient, admin_user, member_user, ner_task, project_editor):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]
    await client.post(f"/api/v1/annotations/{ann_id}/submit", headers=auth_headers(admin_user))

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_import(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(b"[]"), "application/json")},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_export(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/export",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_list_members(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/members",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_update_config(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.patch(
        f"/api/v1/projects/{ner_project.id}",
        json={"config": {"labels": ["PER"]}},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_add_members(client: AsyncClient, member_user, admin_user, ner_project, project_editor):
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/members",
        json={"user_id": admin_user.id, "role": "EDITOR"},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_editor_cannot_create_glossary(client: AsyncClient, member_user, ner_project, project_editor):
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "test", "translations": {}},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


# ===== MANAGER can do project management =====


@pytest.mark.asyncio
async def test_manager_can_review(
    client: AsyncClient, admin_user, second_user, ner_task, project_manager
):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]
    await client.post(f"/api/v1/annotations/{ann_id}/submit", headers=auth_headers(admin_user))

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_manager_import_creates_pending(
    client: AsyncClient, second_user, ner_project, project_manager
):
    """Non-admin MANAGER importing data creates a pending import."""
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(b"[]"), "application/json")},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 201
    assert res.json()["status"] == "pending_approval"


@pytest.mark.asyncio
async def test_manager_can_add_editor(
    client: AsyncClient, db_session, second_user, member_user, ner_project, project_manager
):
    """Project MANAGER can add EDITOR but not MANAGER."""
    # Can add EDITOR
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/members",
        json={"user_id": member_user.id, "role": "EDITOR"},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 201

    # Cannot add MANAGER (only admin can)
    third = models.User(
        email="third@test.com",
        password_hash="x",
        full_name="Third",
        role=models.GlobalRole.USER,
    )
    db_session.add(third)
    await db_session.commit()
    await db_session.refresh(third)

    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/members",
        json={"user_id": third.id, "role": "MANAGER"},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 403


# ===== ADMIN bypasses all project checks =====


@pytest.mark.asyncio
async def test_admin_bypasses_project_membership(client: AsyncClient, admin_user, ner_project):
    """Admin can access project endpoints without being a member."""
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/members",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_admin_import_is_direct(client: AsyncClient, admin_user, ner_project):
    """Admin importing data goes through directly."""
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(b"[]"), "application/json")},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 201
    assert res.json()["status"] == "success"


@pytest.mark.asyncio
async def test_admin_can_approve_pending_import(
    client: AsyncClient, admin_user, second_user, ner_project, project_manager
):
    """Admin can approve a pending import."""
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(b'[{"text": "hello", "id": "1"}]'), "application/json")},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 201
    pending_id = res.json()["pending_import_id"]

    res = await client.post(
        f"/api/v1/projects/pending-imports/{pending_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "APPROVED"
    assert res.json()["task_count"] == 1


# ===== Anti-self-modification =====


@pytest.mark.asyncio
async def test_cannot_change_own_project_role(
    client: AsyncClient, second_user, ner_project, project_manager
):
    res = await client.patch(
        f"/api/v1/projects/{ner_project.id}/members/{second_user.id}",
        json={"role": "EDITOR"},
        headers=auth_headers(second_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_cannot_remove_self_from_project(
    client: AsyncClient, second_user, ner_project, project_manager
):
    res = await client.delete(
        f"/api/v1/projects/{ner_project.id}/members/{second_user.id}",
        headers=auth_headers(second_user),
    )
    assert res.status_code == 400


# ===== Global role management =====


@pytest.mark.asyncio
async def test_admin_can_change_user_to_admin(client: AsyncClient, admin_user, member_user):
    res = await client.patch(
        f"/api/v1/users/{member_user.id}/role",
        json={"role": "ADMIN"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_admin_cannot_demote_another_admin(client: AsyncClient, db_session, admin_user, member_user):
    """Cannot change role of another admin."""
    member_user.role = models.GlobalRole.ADMIN
    await db_session.commit()

    res = await client.patch(
        f"/api/v1/users/{member_user.id}/role",
        json={"role": "USER"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 403

    # Restore
    member_user.role = models.GlobalRole.USER
    await db_session.commit()


@pytest.mark.asyncio
async def test_cannot_change_own_global_role(client: AsyncClient, admin_user):
    res = await client.patch(
        f"/api/v1/users/{admin_user.id}/role",
        json={"role": "USER"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 400


# ===== My-role endpoint =====


@pytest.mark.asyncio
async def test_my_role_returns_project_role(
    client: AsyncClient, member_user, ner_project, project_editor
):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/my-role",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200
    assert res.json()["role"] == "EDITOR"


@pytest.mark.asyncio
async def test_my_role_returns_admin_for_admin(client: AsyncClient, admin_user, ner_project):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/my-role",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["role"] == "ADMIN"


@pytest.mark.asyncio
async def test_my_role_403_for_non_member(client: AsyncClient, member_user, ner_project):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/my-role",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


# ===== Deactivated user blocked =====


@pytest.mark.asyncio
async def test_deactivated_user_blocked(client: AsyncClient, db_session: AsyncSession, admin_user):
    admin_user.is_active = False
    await db_session.commit()

    res = await client.get("/api/v1/users/me", headers=auth_headers(admin_user))
    assert res.status_code == 403

    admin_user.is_active = True
    await db_session.commit()


# ===== Overview stats admin only =====


@pytest.mark.asyncio
async def test_overview_stats_admin_only(client: AsyncClient, member_user):
    res = await client.get("/api/v1/overview-stats", headers=auth_headers(member_user))
    assert res.status_code == 403
