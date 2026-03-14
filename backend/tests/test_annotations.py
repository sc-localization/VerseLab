"""Tests for annotations: create, submit, review, vote, translation memory."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from tests.conftest import auth_headers
from app import models


@pytest.mark.asyncio
async def test_create_annotation(client: AsyncClient, admin_user, ner_task):
    res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": [{"start": 0, "end": 4, "label": "PER", "text": "John"}]},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "DRAFT"
    assert data["task_id"] == ner_task.id


@pytest.mark.asyncio
async def test_submit_annotation(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": [{"start": 0, "end": 4, "label": "PER", "text": "John"}]},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/submit",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "SUBMITTED"


@pytest.mark.asyncio
async def test_submit_others_annotation_fails(
    client: AsyncClient, admin_user, member_user, ner_task, project_member
):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/submit",
        headers=auth_headers(member_user),
    )
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_review_approve(client: AsyncClient, admin_user, ner_task):
    # Create and submit
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": [{"start": 0, "end": 4, "label": "PER", "text": "John"}]},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]
    await client.post(f"/api/v1/annotations/{ann_id}/submit", headers=auth_headers(admin_user))

    # Review approve
    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "APPROVED"
    assert res.json()["is_final"] is True


@pytest.mark.asyncio
async def test_review_reject_with_note(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]
    await client.post(f"/api/v1/annotations/{ann_id}/submit", headers=auth_headers(admin_user))

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "REJECTED", "review_note": "Missing entities"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["status"] == "REJECTED"
    assert res.json()["review_note"] == "Missing entities"


@pytest.mark.asyncio
async def test_invalid_status_transition(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    # Try to approve a DRAFT (should fail — needs SUBMITTED first)
    res = await client.post(
        f"/api/v1/annotations/{ann_id}/review",
        json={"status": "APPROVED"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_vote(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": 1},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["value"] == 1


@pytest.mark.asyncio
async def test_vote_invalid_value(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    res = await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": 5},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_vote_updates_existing(client: AsyncClient, admin_user, ner_task):
    create_res = await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )
    ann_id = create_res.json()["id"]

    await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": 1},
        headers=auth_headers(admin_user),
    )
    res = await client.post(
        f"/api/v1/annotations/{ann_id}/vote",
        json={"value": -1},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["value"] == -1


@pytest.mark.asyncio
async def test_list_task_annotations(client: AsyncClient, admin_user, ner_task):
    # Create 2 annotations
    await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": [{"start": 0, "end": 4, "label": "PER", "text": "John"}]},
        headers=auth_headers(admin_user),
    )
    await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )

    res = await client.get(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert len(res.json()) == 2


@pytest.mark.asyncio
async def test_list_project_annotations(client: AsyncClient, admin_user, ner_project, ner_task):
    await client.post(
        f"/api/v1/tasks/{ner_task.id}/annotations",
        json={"result": []},
        headers=auth_headers(admin_user),
    )

    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/annotations",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    data = res.json()
    assert "items" in data
    assert "total" in data
