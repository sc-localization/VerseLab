# VerseLab Backend

FastAPI application providing REST API for VerseLab.

## Tech Stack

- **FastAPI** — async web framework
- **SQLAlchemy** (async) + **asyncpg** — ORM and PostgreSQL driver
- **Pydantic** — request/response validation
- **Argon2** — password hashing
- **python-jose** — JWT tokens
- **pydantic-settings** — configuration from `.env`

## Setup

### Prerequisites

- Python 3.13+
- [uv](https://docs.astral.sh/uv/) package manager
- PostgreSQL 15+ (or use Docker: `docker compose -f docker-compose.dev.yml up db`)

### Installation

```bash
cd backend

# Install dependencies
uv sync

# Create .env from template
cp .env.example .env
# Edit .env with your database credentials
```

### Configuration

All settings are loaded from environment variables or `.env` file. See `app/config.py`.

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql+asyncpg://postgres:postgres@localhost:5432/verselab_db` | PostgreSQL connection string |
| `SECRET_KEY` | `change-me-in-production` | JWT signing key |
| `ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` (24h) | Token TTL |
| `CORS_ORIGINS` | `["http://localhost:3000", "http://localhost:5173", ...]` | Allowed origins (JSON array) |

### Run

```bash
uv run uvicorn app.main:app --reload
```

API docs: http://localhost:8000/docs

### Run with Docker

```bash
# From project root
docker compose -f docker-compose.dev.yml up backend
```

## Project Structure

```
app/
├── main.py           # FastAPI app, lifespan (auto-creates tables), CORS
├── config.py         # Settings (reads .env via pydantic-settings)
├── database.py       # Async engine, session factory, Base
├── models.py         # SQLAlchemy ORM models (User, Org, Project, Task, etc.)
├── schemas.py        # Pydantic request/response schemas
├── security.py       # JWT creation/validation, Argon2 password hashing
├── permissions.py    # RBAC permission checks (org roles, project roles)
└── routers/
    ├── auth.py           # POST /auth/register, POST /auth/login
    ├── users.py          # GET /users/me, PATCH /users/me
    ├── organizations.py  # CRUD organizations, invite/manage members
    ├── projects.py       # CRUD projects (NER / TRANSLATION types)
    └── tasks.py          # Annotation tasks, assignments
```

## API Overview

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/register` | POST | Create account |
| `/auth/login` | POST | Get JWT token |
| `/users/me` | GET | Current user profile |
| `/organizations/` | GET/POST | List/create organizations |
| `/organizations/{id}/members` | GET/POST | Manage org members |
| `/projects/` | GET/POST | List/create projects |
| `/tasks/` | GET/POST | List/create annotation tasks |

## Auth & RBAC

- **Authentication:** JWT Bearer tokens (24h expiry)
- **Password hashing:** Argon2id
- **Organization roles:** Owner, Admin, Member
- **Project roles:** Manager, Annotator

## Database

Tables are auto-created on startup via `Base.metadata.create_all`. No manual migrations needed for development.

For production, consider setting up [Alembic](https://alembic.sqlalchemy.org/) for migration management.
