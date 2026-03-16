"""Test fixtures for VerseLab backend tests using SQLite in-memory."""
import asyncio
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy import JSON, event
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.dialects.postgresql import JSONB

from app.database import Base, get_db
from app.main import app
from app.security import get_password_hash, create_access_token
from app.middleware.audit import set_audit_session_factory
from app import models


TEST_PASSWORD = "TestPassword123"
TEST_DB_URL = "sqlite+aiosqlite:///:memory:"


# Map JSONB to JSON for SQLite compatibility
JSONB_TO_JSON_MAP = {JSONB: JSON}


@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture
async def db_engine():
    engine = create_async_engine(TEST_DB_URL, echo=False)

    # Patch JSONB columns to JSON for SQLite
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, JSONB):
                column.type = JSON()

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)

    # Restore JSONB types for non-test usage
    for table in Base.metadata.tables.values():
        for column in table.columns:
            if isinstance(column.type, JSON) and not isinstance(column.type, JSONB):
                column.type = JSONB()

    await engine.dispose()


@pytest_asyncio.fixture
async def db_session(db_engine):
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False, class_=AsyncSession)
    async with session_factory() as session:
        yield session


@pytest_asyncio.fixture
async def client(db_engine):
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    set_audit_session_factory(session_factory)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
    set_audit_session_factory(None)


@pytest_asyncio.fixture
async def admin_user(db_session: AsyncSession):
    user = models.User(
        email="admin@test.com",
        password_hash=get_password_hash(TEST_PASSWORD),
        full_name="Admin User",
        role=models.GlobalRole.ADMIN,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest_asyncio.fixture
async def member_user(db_session: AsyncSession):
    user = models.User(
        email="member@test.com",
        password_hash=get_password_hash(TEST_PASSWORD),
        full_name="Member User",
        role=models.GlobalRole.USER,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest_asyncio.fixture
async def second_user(db_session: AsyncSession):
    user = models.User(
        email="second@test.com",
        password_hash=get_password_hash(TEST_PASSWORD),
        full_name="Second User",
        role=models.GlobalRole.USER,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


def auth_headers(user: models.User) -> dict:
    token = create_access_token({"sub": user.email, "id": user.id})
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def ner_project(db_session: AsyncSession, admin_user: models.User):
    project = models.Project(
        name="Test NER Project",
        type="NER",
        created_by=admin_user.id,
        config={"labels": ["PER", "ORG", "LOC"]},
    )
    db_session.add(project)
    await db_session.commit()
    await db_session.refresh(project)
    return project


@pytest_asyncio.fixture
async def translation_project(db_session: AsyncSession, admin_user: models.User):
    project = models.Project(
        name="Test Translation Project",
        type="TRANSLATION",
        created_by=admin_user.id,
        config={"source_language": "en", "target_languages": ["ru"]},
    )
    db_session.add(project)
    await db_session.commit()
    await db_session.refresh(project)
    return project


@pytest_asyncio.fixture
async def ner_task(db_session: AsyncSession, ner_project: models.Project):
    task = models.Task(
        project_id=ner_project.id,
        data={"text": "John went to New York", "original_id": "test_001"},
    )
    db_session.add(task)
    await db_session.commit()
    await db_session.refresh(task)
    return task


@pytest_asyncio.fixture
async def project_editor(
    db_session: AsyncSession, ner_project: models.Project, member_user: models.User
):
    """member_user as EDITOR in ner_project."""
    pm = models.ProjectMember(
        user_id=member_user.id,
        project_id=ner_project.id,
        role=models.RoleProject.EDITOR,
    )
    db_session.add(pm)
    await db_session.commit()
    return pm


@pytest_asyncio.fixture
async def project_member(
    db_session: AsyncSession, ner_project: models.Project, member_user: models.User
):
    """Alias: member_user as EDITOR in ner_project (backward compat)."""
    pm = models.ProjectMember(
        user_id=member_user.id,
        project_id=ner_project.id,
        role=models.RoleProject.EDITOR,
    )
    db_session.add(pm)
    await db_session.commit()
    return pm


@pytest_asyncio.fixture
async def project_manager(
    db_session: AsyncSession, ner_project: models.Project, second_user: models.User
):
    """second_user as MANAGER in ner_project."""
    pm = models.ProjectMember(
        user_id=second_user.id,
        project_id=ner_project.id,
        role=models.RoleProject.MANAGER,
    )
    db_session.add(pm)
    await db_session.commit()
    return pm
