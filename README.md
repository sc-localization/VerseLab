# VerseLab

Self-hosted annotation platform for Star Citizen localization. Provides collaborative NER annotation with RBAC, review workflows, and VerseBridge integration — features that Label Studio locks behind a paid tier.

**Stack:** FastAPI + React/TypeScript (MUI, MobX) + PostgreSQL (async SQLAlchemy + asyncpg)

## Quick Start (Docker)

The fastest way to run VerseLab — no need to install Python, Node.js, or PostgreSQL.

**Prerequisites:** [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/install/)

### Local development

```bash
# First time: build and start database + backend with hot-reload
docker compose -f docker-compose.dev.yml up -d --build

# After code changes: rebuild
docker compose -f docker-compose.dev.yml build && docker compose -f docker-compose.dev.yml up -d

# View logs
docker compose -f docker-compose.dev.yml logs -f backend

# Stop without destroying network
docker compose -f docker-compose.dev.yml stop

# In a separate terminal — start frontend with HMR
cd frontend && npm install && npm run dev
```

- API: http://localhost:8000/docs (Swagger)
- UI: http://localhost:5173

### Production (VPS / remote server)

The production setup uses a "Single Source of Truth" architecture. All configuration for Database, Backend, and Frontend is managed through a single `.env` file in the project root.

```bash
# 1. Clone the repo
git clone <repo-url> && cd VerseLab

# 2. Create .env from template
cp .env.example .env

# 3. Set secure values
nano .env
```

**Key Production Variables in root `.env`:**

| Variable | Description |
|----------|-------------|
| `API_V1_STR` | **API Version Contract.** Defines the prefix for all routes (e.g., `/api/v1`). Synced across both services. |
| `DB_PASSWORD` | Strong password for PostgreSQL. |
| `SECRET_KEY` | JWT signing key (generate with: `python3 -c "import secrets; print(secrets.token_urlsafe(64))"`) |
| `CORS_ORIGINS` | Set to your domain (e.g., `https://verselab.io`) to restrict API access. |
| `VITE_API_URL` | Set to `${API_V1_STR}` to ensure the frontend matches the backend version. |

```bash
# 4. Build and start all services
# Note: Changing VITE_* variables requires a rebuild:
docker compose up -d --build
```

The app will be available at `http://<your-server-ip>` (port 80). Nginx handles the routing and security headers.

### Accessing from other machines

By default, Docker binds to `0.0.0.0`, so the app is accessible from any machine on the network.

1. **Find your server IP:**
   ```bash
   # On the server
   ip addr show | grep "inet "
   # or
   hostname -I
   ```

2. **Open firewall ports** (if firewall is enabled):
   ```bash
   # UFW (Ubuntu/Debian)
   sudo ufw allow 80/tcp    # production (nginx serves frontend + proxies API)

   # firewalld (CentOS/RHEL)
   sudo firewall-cmd --permanent --add-port=80/tcp
   sudo firewall-cmd --reload
   ```

3. **Access from other computers:**
   - Production: `http://<server-ip>`

4. **(Optional) Custom domain:** Point a domain to your server IP and set up a reverse proxy (nginx/Caddy) with SSL.

## Manual Setup (without Docker)

If you prefer running services directly:

### 1. PostgreSQL

```bash
# Install
sudo apt update && sudo apt install postgresql postgresql-contrib
sudo service postgresql start

# Create database
sudo -u postgres psql -c "CREATE DATABASE verselab_db;"
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
```

### 2. Backend

```bash
cd backend
cp .env.example .env     # edit .env with your DB credentials
uv sync                  # install dependencies
uv run uvicorn app.main:app --reload
```

API: http://localhost:8000/docs

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

UI: http://localhost:5173

## Project Structure

```
VerseLab/
├── docker-compose.yml        # production (db + backend + frontend/nginx)
├── docker-compose.dev.yml    # development (db + backend with hot-reload)
├── .env.example              # environment variables template
│
├── backend/                  # FastAPI application
│   ├── Dockerfile
│   ├── app/
│   │   ├── main.py           # app entrypoint, lifespan, routers
│   │   ├── config.py         # pydantic-settings (.env loader)
│   │   ├── database.py       # async SQLAlchemy engine
│   │   ├── models.py         # ORM models
│   │   ├── schemas.py        # Pydantic schemas
│   │   ├── security.py       # JWT auth, Argon2 password hashing
│   │   ├── permissions.py    # RBAC checks
│   │   └── routers/
│   │       ├── auth.py       # register, login
│   │       ├── users.py      # user management
│   │       ├── organizations.py
│   │       ├── projects.py   # NER / TRANSLATION projects
│   │       └── tasks.py      # annotation tasks
│   └── pyproject.toml
│
└── frontend/                 # React application
    ├── Dockerfile
    ├── nginx.conf            # production nginx config
    └── src/
        ├── api/              # axios client
        ├── components/       # UI components, editors
        ├── pages/            # Dashboard, Auth, Workspace, etc.
        ├── routes/           # routing, protected routes
        └── store/            # MobX stores
```

## Database

- Tables are created automatically on first backend start (`Base.metadata.create_all`)
- Data persists across restarts (Docker named volume `pgdata`)
- To reset the database: `docker compose down -v` (deletes all data)
- Recommended GUI clients: [DBeaver](https://dbeaver.io/) (free), [pgAdmin](https://www.pgadmin.org/), [DataGrip](https://www.jetbrains.com/datagrip/) (paid)

**Connection settings for GUI clients:**

| Parameter | Value |
|-----------|-------|
| Host      | `localhost` |
| Port      | `5432` |
| Database  | `verselab_db` |
| User      | `postgres` |
| Password  | value from `.env` (`postgres` for dev) |

## Integration with VerseBridge

VerseLab is part of the `sc_localization` ecosystem. It replaces the Streamlit annotation UI in VerseBridge's NER pipeline.

### Data Flow

```
VerseBridge (extract)          VerseLab (annotate/review)       VerseBridge (train/translate)
─────────────────────          ────────────────────────         ─────────────────────────────
NER extraction                 Import → Annotate → Review       BIO conversion → Training
  │                              ▲              │                 ▲
  ▼                              │              ▼                 │
ner_unannotated.json ──────► POST /import    GET /export ──────► dataset_corrected.json
```

### Data Format (JSONDataNERType)

```json
[
  {
    "id": "key_name",
    "text": "cleaned text string",
    "entities": [
      {"start": 0, "end": 5, "label": "PER"}
    ]
  }
]
```

### NER Entity Categories

Standard: `PER`, `ORG`, `MISC`, `GPE`, `FAC`, `LOC`, `PRODUCT`, `EVENT`, `QUANTITY`, `DATE`, `MONEY`

Game-specific: `SHIP`, `ARMOR`, `WEAPON`

### How VerseBridge Uses Annotated Data

1. Corrected entities → BIO conversion (token-level labels)
2. BIO data → fine-tune NER model (roberta-large-ner-english)
3. Fine-tuned model → extract entities from new text
4. Entities → regex patterns → placeholders (`<N_0>`, `<N_1>`)
5. Placeholders protect game terms during MADLAD-400 translation
6. After translation, placeholders are restored to original terms
