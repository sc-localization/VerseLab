"""Tests for auth endpoints: setup, login, register, refresh."""
import pytest
from httpx import AsyncClient
from tests.conftest import TEST_PASSWORD, auth_headers


@pytest.mark.asyncio
async def test_setup_status_no_users(client: AsyncClient):
    res = await client.get("/api/v1/auth/setup-status")
    assert res.status_code == 200
    assert res.json()["is_setup"] is False


@pytest.mark.asyncio
async def test_setup_creates_admin(client: AsyncClient):
    res = await client.post("/api/v1/auth/setup", json={
        "email": "first@test.com",
        "password": "SecurePass123!",
        "full_name": "First Admin",
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_setup_twice_fails(client: AsyncClient):
    await client.post("/api/v1/auth/setup", json={
        "email": "first@test.com",
        "password": "SecurePass123!",
        "full_name": "First Admin",
    })
    res = await client.post("/api/v1/auth/setup", json={
        "email": "second@test.com",
        "password": "SecurePass456!",
        "full_name": "Second Admin",
    })
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_setup_weak_password(client: AsyncClient):
    res = await client.post("/api/v1/auth/setup", json={
        "email": "admin@test.com",
        "password": "short",
        "full_name": "Admin",
    })
    assert res.status_code == 400


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient, admin_user):
    res = await client.post("/api/v1/auth/login", data={
        "username": "admin@test.com",
        "password": TEST_PASSWORD,
    })
    assert res.status_code == 200
    assert "access_token" in res.json()


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient, admin_user):
    res = await client.post("/api/v1/auth/login", data={
        "username": "admin@test.com",
        "password": "WrongPassword123",
    })
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_login_nonexistent_user(client: AsyncClient):
    res = await client.post("/api/v1/auth/login", data={
        "username": "nobody@test.com",
        "password": "SomePassword123",
    })
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_refresh_token(client: AsyncClient, admin_user):
    login_res = await client.post("/api/v1/auth/login", data={
        "username": "admin@test.com",
        "password": TEST_PASSWORD,
    })
    refresh = login_res.json()["refresh_token"]

    res = await client.post("/api/v1/auth/refresh", json={
        "refresh_token": refresh,
    })
    assert res.status_code == 200
    assert "access_token" in res.json()


@pytest.mark.asyncio
async def test_refresh_invalid_token(client: AsyncClient):
    res = await client.post("/api/v1/auth/refresh", json={
        "refresh_token": "invalid.token.here",
    })
    assert res.status_code == 401


@pytest.mark.asyncio
async def test_protected_endpoint_no_token(client: AsyncClient):
    res = await client.get("/api/v1/users/me")
    assert res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_protected_endpoint_with_token(client: AsyncClient, admin_user):
    res = await client.get("/api/v1/users/me", headers=auth_headers(admin_user))
    assert res.status_code == 200
    assert res.json()["email"] == "admin@test.com"
