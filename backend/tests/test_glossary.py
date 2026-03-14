"""Tests for glossary CRUD endpoints."""
import pytest
from httpx import AsyncClient
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_create_glossary_term(client: AsyncClient, admin_user, ner_project):
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={
            "source_term": "Hurston Dynamics",
            "translations": {"ru": "Херстон Дайнамикс"},
            "notes": "Corporation on Hurston",
        },
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 201
    data = res.json()
    assert data["source_term"] == "Hurston Dynamics"
    assert data["translations"]["ru"] == "Херстон Дайнамикс"


@pytest.mark.asyncio
async def test_list_glossary(client: AsyncClient, admin_user, ner_project):
    # Create a term first
    await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "New Babbage", "translations": {"ru": "Нью Бэббидж"}},
        headers=auth_headers(admin_user),
    )

    res = await client.get(
        f"/api/v1/projects/{ner_project.id}/glossary",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    terms = res.json()
    assert len(terms) >= 1


@pytest.mark.asyncio
async def test_update_glossary_term(client: AsyncClient, admin_user, ner_project):
    create_res = await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "Area 18", "translations": {}},
        headers=auth_headers(admin_user),
    )
    term_id = create_res.json()["id"]

    res = await client.patch(
        f"/api/v1/glossary/{term_id}",
        json={"translations": {"ru": "Зона 18"}, "notes": "On ArcCorp"},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 200
    assert res.json()["translations"]["ru"] == "Зона 18"


@pytest.mark.asyncio
async def test_delete_glossary_term(client: AsyncClient, admin_user, ner_project):
    create_res = await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "Lorville", "translations": {}},
        headers=auth_headers(admin_user),
    )
    term_id = create_res.json()["id"]

    res = await client.delete(
        f"/api/v1/glossary/{term_id}",
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 204


@pytest.mark.asyncio
async def test_duplicate_glossary_term_fails(client: AsyncClient, admin_user, ner_project):
    await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "MicroTech", "translations": {}},
        headers=auth_headers(admin_user),
    )
    res = await client.post(
        f"/api/v1/projects/{ner_project.id}/glossary",
        json={"source_term": "MicroTech", "translations": {}},
        headers=auth_headers(admin_user),
    )
    assert res.status_code == 400
