"""Tests for project CRUD, members, import/export."""
import io
import json
import pytest
from httpx import AsyncClient
from tests.conftest import auth_headers
from app import models


@pytest.mark.asyncio
async def test_create_project(client: AsyncClient, admin_user):
    res = await client.post("/api/v1/projects/", json={
        "name": "My NER Project",
        "type": "NER",
    }, headers=auth_headers(admin_user))
    assert res.status_code == 201
    data = res.json()
    assert data["name"] == "My NER Project"
    assert data["type"] == "NER"


@pytest.mark.asyncio
async def test_create_project_non_admin_fails(client: AsyncClient, member_user):
    res = await client.post("/api/v1/projects/", json={
        "name": "Unauthorized",
        "type": "NER",
    }, headers=auth_headers(member_user))
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_list_projects(client: AsyncClient, admin_user, ner_project):
    res = await client.get("/api/v1/projects/", headers=auth_headers(admin_user))
    assert res.status_code == 200
    projects = res.json()
    assert len(projects) >= 1
    assert any(p["name"] == "Test NER Project" for p in projects)


@pytest.mark.asyncio
async def test_get_project(client: AsyncClient, admin_user, ner_project):
    res = await client.get(f"/api/v1/projects/{ner_project.id}", headers=auth_headers(admin_user))
    assert res.status_code == 200
    assert res.json()["name"] == "Test NER Project"


@pytest.mark.asyncio
async def test_update_project(client: AsyncClient, admin_user, ner_project):
    res = await client.patch(f"/api/v1/projects/{ner_project.id}", json={
        "name": "Updated Name",
        "config": {"labels": ["PER", "ORG", "LOC", "SHIP"]},
    }, headers=auth_headers(admin_user))
    assert res.status_code == 200


@pytest.mark.asyncio
async def test_delete_project(client: AsyncClient, admin_user):
    create_res = await client.post("/api/v1/projects/", json={
        "name": "To Delete", "type": "NER",
    }, headers=auth_headers(admin_user))
    pid = create_res.json()["id"]

    res = await client.delete(f"/api/v1/projects/{pid}", headers=auth_headers(admin_user))
    assert res.status_code == 204


@pytest.mark.asyncio
async def test_add_member(client: AsyncClient, admin_user, member_user, ner_project):
    res = await client.post(f"/api/v1/projects/{ner_project.id}/members", json={
        "user_id": member_user.id,
        "role": "MEMBER",
    }, headers=auth_headers(admin_user))
    assert res.status_code == 201
    assert res.json()["role"] == "MEMBER"


@pytest.mark.asyncio
async def test_list_members(client: AsyncClient, admin_user, ner_project, project_member):
    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/members",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert len(res.json()) >= 1


@pytest.mark.asyncio
async def test_remove_member(client: AsyncClient, admin_user, ner_project, member_user, project_member):
    res = await client.delete(
        f"/api/v1/projects/{ner_project.id}/members/{member_user.id}",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 204


@pytest.mark.asyncio
async def test_import_json_ner(client: AsyncClient, admin_user, ner_project):
    data = json.dumps([
        {"id": "key1", "text": "Hello world", "entities": []},
        {"id": "key2", "text": "Test text", "entities": [{"start": 0, "end": 4, "label": "PER"}]},
    ])
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import",
        files={"file": ("test.json", io.BytesIO(data.encode()), "application/json")},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 201
    assert res.json()["count"] == 2


@pytest.mark.asyncio
async def test_import_preview(client: AsyncClient, admin_user, ner_project):
    data = json.dumps([
        {"id": "key1", "text": "Hello world", "entities": []},
        {"id": "key2", "text": "Test text", "entities": [{"start": 0, "end": 4, "label": "PER"}]},
    ])
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/import-preview",
        files={"file": ("test.json", io.BytesIO(data.encode()), "application/json")},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    preview = res.json()
    assert preview["total_tasks"] == 2
    assert preview["with_entities"] == 1
    assert preview["entities_count"] == 1
    assert len(preview["sample"]) == 2
