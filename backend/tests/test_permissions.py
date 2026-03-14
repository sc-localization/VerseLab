"""Tests for RBAC permissions: admin, manager, member access control."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from tests.conftest import auth_headers
from app import models


@pytest.mark.asyncio
async def test_admin_can_create_project(client: AsyncClient, admin_user):
    res = await client.post("/api/v1/projects/", json={
        "name": "Admin Project", "type": "NER",
    }, headers=auth_headers(admin_user))
    assert res.status_code == 201


@pytest.mark.asyncio
async def test_member_cannot_create_project(client: AsyncClient, member_user):
    res = await client.post("/api/v1/projects/", json={
        "name": "Member Project", "type": "NER",
    }, headers=auth_headers(member_user))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_delete_project(client: AsyncClient, member_user, ner_project):
    res = await client.delete(
        f"/api/v1/projects/{ner_project.id}",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_list_members(client: AsyncClient, member_user, ner_project, project_member):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/members",
        headers=auth_headers(member_user),
    )
    # Members can't list project members (requires MANAGER)
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_member_cannot_import(client: AsyncClient, member_user, ner_project, project_member):
    import io
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(b"[]"), "application/json")},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_admin_bypasses_project_role(client: AsyncClient, admin_user, ner_project):
    """Admin can access project endpoints even without being a member."""
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/members",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_member_can_annotate(client: AsyncClient, member_user, ner_task, project_member):
    res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_member_can_vote(client: AsyncClient, admin_user, member_user, ner_task, project_member):
    # Create annotation as admin
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    # Member votes
    res = await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": 1},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_member_cannot_review(client: AsyncClient, admin_user, member_user, ner_task, project_member):
    # Create and submit annotation
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]
    await client.post(f"/api/v1/annotations/{ann_id}/submit", headers=auth_headers(admin_user))

    # Member tries to review
    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_deactivated_user_blocked(client: AsyncClient, db_session: AsyncSession, admin_user):
    """Deactivated users should be blocked from accessing endpoints."""
    admin_user.is_active = False
    await db_session.commit()

    res = await client.get("/api/v1/users/me", headers=auth_headers(admin_user))
    assert res.status_code == 403

    # Restore
    admin_user.is_active = True
    await db_session.commit()
