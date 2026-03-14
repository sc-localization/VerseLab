# VerseLab Frontend

React single-page application for VerseLab.

## Tech Stack

- **React 19** — UI framework
- **TypeScript** — type safety
- **MUI (Material UI) 7** — component library
- **MobX** — state management
- **React Router 7** — client-side routing
- **Axios** — HTTP client
- **Vite 7** — build tool and dev server

## Setup

### Prerequisites

- Node.js 18+

### Installation

```bash
cd frontend
npm install
```

### Run (development)

```bash
npm run dev
```

UI: http://localhost:5173

Make sure the backend is running on http://localhost:8000 (or update API base URL in `src/api/client.ts`).

### Build (production)

```bash
npm run build     # TypeScript check + Vite build
npm run preview   # preview production build locally
```

Output goes to `dist/` — served by nginx in Docker.

### Run with Docker

```bash
# From project root — builds and serves via nginx
docker compose up frontend
```

## Available Scripts

| Command            | Description                         |
| ------------------ | ----------------------------------- |
| `npm run dev`      | Start Vite dev server with HMR      |
| `npm run build`    | Type-check and build for production |
| `npm run preview`  | Preview production build            |
| `npm run lint`     | Run ESLint                          |
| `npm run lint:fix` | Run ESLint with auto-fix            |
| `npm run format`   | Format code with Prettier           |

## Project Structure

```
src/
├── main.tsx                  # App entrypoint
├── App.tsx                   # Root component, router setup
├── theme.ts                  # MUI theme configuration
├── api/
│   └── client.ts             # Axios instance, interceptors
├── store/
│   └── authStore.ts          # MobX auth state (token, user)
├── routes/
│   ├── index.tsx             # Route definitions
│   └── ProtectedRoute.tsx    # Auth guard
├── pages/
│   ├── Auth.tsx              # Login/register page
│   ├── Dashboard.tsx         # Main dashboard
│   ├── Workspace.tsx         # Annotation workspace
│   └── ProjectSettings.tsx   # Project configuration
└── components/
    ├── AuthForm.tsx           # Login/register form
    └── editors/
        ├── NEREditor.tsx      # NER annotation editor
        └── TranslationEditor.tsx  # Translation editor
```

## Code Quality

- **ESLint** — linting with React, hooks, a11y, and Prettier plugins
- **Prettier** — code formatting
- **TypeScript** — strict mode via `tsc -b`

## Production Deployment

In production, the frontend is built into static files and served by nginx. The nginx config (`nginx.conf`) handles:

- SPA routing (all paths → `index.html`)
- Proxying `/api/*` and `/auth/*` requests to the backend container
