<div align="center">

<img src="docs/screenshots/dashboard.png" alt="TaskBoard dashboard with tasks grouped by due date" width="100%" />

# TaskBoard

**A real-time to-do board for groups. Everyone owns their own list, and the whole group sees everyone's progress live.**

[![Live demo](https://img.shields.io/badge/Live_demo-to--do--collab.vercel.app-6366f1?style=for-the-badge&logo=vercel&logoColor=white)](https://to-do-collab.vercel.app)

![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=000)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-adapter-DC382D?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-e2e-2EAD33?logo=playwright&logoColor=white)
[![CI](https://github.com/Sumistha-roy04/To_Do_Collab/actions/workflows/ci.yml/badge.svg)](https://github.com/Sumistha-roy04/To_Do_Collab/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<sub>The API runs on Render, so the first request can be slow while the server wakes up.</sub>

</div>

## 📑 Table of contents

- [Features](#-features)
- [Screenshots](#-screenshots)
- [Tech stack](#️-tech-stack)
- [Architecture](#️-architecture)
- [Engineering notes](#-engineering-notes)
- [Getting started](#-getting-started)
- [Run with Docker](#-run-with-docker)
- [Environment variables](#-environment-variables)
- [Usage](#-usage)
- [API reference](#-api-reference)
- [Testing](#-testing)
- [Project structure](#-project-structure)
- [Deployment](#️-deployment)
- [Roadmap](#️-roadmap)
- [Contributing](#-contributing)
- [License](#-license)

## ✨ Features

Made for flatmates, project teams and study circles. You can tick off your own tasks, and only *watch* your friends tick off theirs.

| Area | What you get |
|---|---|
| **Workspaces** | Create a workspace and share an invite code like `STUD-4K9Z`. The owner can rename it, change the code, remove members or delete it |
| **Own your tasks** | Every member can read every task, but only its author can edit, complete or delete it. The server enforces this, not just the UI |
| **Real-time sync** | Task changes, joins, removals and who is online arrive over Socket.IO. A removed member is dropped from the live room immediately |
| **Date-wise board** | Tasks grouped into Overdue, Today, Tomorrow, Upcoming and No date, with a calendar filter |
| **Analytics** | Assigned and completed tasks per day, week or month, for you or the whole group |
| **Activity and notifications** | Every create, edit, complete and delete is logged per workspace |
| **Everywhere** | Search, filters, profiles with avatars and a responsive layout |

## 📸 Screenshots

| Analytics | Mobile |
|---|---|
| <img src="docs/screenshots/analytics.png" alt="Assigned and completed tasks over time" /> | <img src="docs/screenshots/mobile.png" alt="Dashboard on a phone" width="260" /> |

## 🛠️ Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Router, axios, lucide-react |
| Backend | Node.js, TypeScript, Express, Mongoose, JWT access tokens + rotating refresh cookies, bcryptjs, express-rate-limit |
| Shared | `shared/types.ts`: API and Socket.IO event types used by both apps |
| Realtime | Socket.IO rooms per workspace and per user, Redis adapter for several API instances |
| Data | MongoDB, Redis (optional, for scaling) |
| Observability | pino JSON logs with request ids, Sentry (optional) on API and frontend |
| Testing and tooling | node:test + supertest, Vitest, Playwright, Docker Compose, GitHub Actions |
| Hosting | Vercel (frontend), Render (API), MongoDB Atlas |

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React + Vite SPA]
  end
  subgraph API[API instances, 1..n]
    A1[Express REST + Socket.IO]
    A2[Express REST + Socket.IO]
  end
  R[(Redis<br/>pub/sub + presence)]
  DB[(MongoDB)]
  S[Sentry]

  UI -- "REST /api<br/>Bearer access token" --> A1
  UI -- "refresh cookie<br/>/api/auth/refresh" --> A1
  UI <-- "live events" --> A2
  A1 --> DB
  A2 --> DB
  A1 <--> R
  A2 <--> R
  A1 -. errors .-> S
```

Every REST write emits an event into a `workspace:<id>` room (and `user:<id>` for personal notifications), so all open tabs update without polling. With `REDIS_URL` set, the Socket.IO Redis adapter relays those events between API instances, so a change saved on one server reaches people connected to another.

### Sessions

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  B->>A: POST /auth/login
  A-->>B: access token (15 min, kept in memory) + httpOnly refresh cookie
  B->>A: GET /tasks (Authorization: Bearer ...)
  A-->>B: 401 when the access token expired
  B->>A: POST /auth/refresh (cookie + CSRF header)
  A-->>B: new access token + new refresh cookie (old one revoked)
  B->>A: retry GET /tasks
```

Refresh tokens are random, stored only as SHA-256 hashes, and rotate on every use. If an old token is ever replayed, the whole session family is revoked, because that means it was stolen.

## 🧠 Engineering notes

- **Authorization in one place.** `getMemberWorkspace` and `getOwnedWorkspace` guard every route, and the tests check that non-members get `403` on every read and write.
- **No N+1 queries.** Lists of tasks or members load their users with one `$in` query instead of one query per row.
- **Safe failures.** Async errors go to one error handler, so a bad request returns a clean `4xx`/`500` instead of crashing the process. Inputs (priority, dates, avatar images) are validated.
- **Sessions done properly.** Short lived access tokens live in memory, never in `localStorage`. The refresh token is an httpOnly cookie with rotation and reuse detection. Cookie endpoints need a CSRF header, and only `CLIENT_ORIGINS` may send credentials.
- **Scales out.** Socket.IO uses a Redis adapter and presence lives in Redis, so `docker compose up --scale api=2` works. A test runs two real servers and checks that an update on one reaches a client on the other.
- **Observable.** Every request gets an `X-Request-Id` that appears in the JSON logs and in Sentry, and 500 responses return it so a bug report can be traced.
- **One source of truth for types.** `shared/types.ts` describes every API response and Socket.IO event, so the frontend and backend can't drift apart.
- **Time zones.** Due dates are plain `YYYY-MM-DD` strings compared in local time, so a task due "today" is never shown as overdue late in the evening.

## 🚀 Getting started

### Prerequisites

- Node.js 20 or newer
- MongoDB: local, Docker or a free [Atlas](https://www.mongodb.com/atlas) cluster

### Run locally

```bash
git clone https://github.com/Sumistha-roy04/To_Do_Collab.git
cd To_Do_Collab

# MongoDB (skip if you use Atlas)
docker run -d --name mongo -p 27017:27017 mongo:7

# Backend on http://localhost:5001
cd backend
cp .env.example .env        # set MONGO_URI and JWT_SECRET
npm install
npm run dev

# Frontend on http://localhost:5173 (in a second terminal, from the project root)
cd frontend
npm install
npm run dev
```

## 🐳 Run with Docker

```bash
docker compose up --build              # http://localhost:8080
docker compose up --build --scale api=2  # two API replicas sharing live updates through Redis
```

Compose starts MongoDB, Redis, the API and nginx. nginx serves the frontend and proxies `/api` and `/socket.io` to the API replicas.

## 🔐 Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| backend | `MONGO_URI` | MongoDB connection string |
| backend | `JWT_SECRET` | Secret for signing access tokens (always set in production) |
| backend | `CLIENT_ORIGINS` | Comma-separated frontend URLs allowed to use cookie sessions. Required in production |
| backend | `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_DAYS` | Session lifetimes, default `15m` and `30` |
| backend | `COOKIE_SAMESITE` | `none` (default in production, for a frontend on another domain) or `lax` |
| backend | `REDIS_URL` | Optional. Enables the Socket.IO Redis adapter and shared presence |
| backend | `SENTRY_DSN` | Optional. Sends server errors to Sentry |
| backend | `LOG_LEVEL` / `PORT` | Defaults `info` and `5001` |
| frontend | `VITE_BACKEND_URL` | Backend URL in production, e.g. `https://your-api.onrender.com` |
| frontend | `VITE_SENTRY_DSN` | Optional. Sends browser errors to Sentry |

## 💡 Usage

1. Register, create a workspace and copy its invite code.
2. In a private window, register a second account and join with the code.
3. Add a task in one window and watch it appear in the other.
4. Try to complete the other person's task: only its author can.

## 🔌 API reference

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/auth/register`, `/api/auth/login` | returns `{ accessToken, user }` and sets the refresh cookie |
| `POST` | `/api/auth/refresh`, `/api/auth/logout` | cookie + `x-taskboard-csrf: 1` header |
| `POST` | `/api/auth/logout-all` | signs out every device |
| `GET` / `PUT` | `/api/auth/me`, `/api/auth/profile` | current user |
| `GET` / `POST` | `/api/workspaces` | list mine / create |
| `POST` | `/api/workspaces/join` | `{ inviteCode }` |
| `GET` / `PUT` / `DELETE` | `/api/workspaces/:id` | read (members), edit and delete (owner) |
| `POST` | `/api/workspaces/:id/regenerate-code` | owner |
| `DELETE` | `/api/workspaces/:id/members/:userId` | owner |
| `GET` | `/api/tasks/workspace/:workspaceId` | members |
| `POST` / `PUT` / `DELETE` | `/api/tasks`, `/api/tasks/:id` | author only for edits |
| `PATCH` | `/api/tasks/:id/toggle` | author only |
| `GET` | `/api/activity/:workspaceId`, `/api/notifications` | feeds |
| `PATCH` | `/api/notifications/read-all`, `/api/notifications/:id/read` | mark as read |
| `GET` | `/api/health` | liveness + database status |

## 🧪 Testing

```bash
cd backend && npm test     # 39 API + Socket.IO tests against real MongoDB (set REDIS_URL_TEST for the multi-server tests)
cd frontend && npm test    # 23 unit tests (due dates, filters, progress)
cd e2e && npx playwright test   # 6 browser tests: sessions and two people collaborating live
```

The Playwright suite opens two separate browser profiles. One person creates a workspace, the other joins with the invite code, and the test checks that tasks, completions, deletions and member removal show up on the other screen without a reload.

GitHub Actions runs type checks, all three suites, a production build, `npm audit` and a `docker compose` smoke test with two API replicas on every pull request and every push to `main` or `dev`.

## 📁 Project structure

```
To_Do_Collab/
├── shared/types.ts          # API + Socket.IO types used by both apps
├── backend/
│   ├── server.ts            # starts HTTP + Socket.IO, graceful shutdown
│   ├── src/
│   │   ├── app.ts           # Express app factory (used by the server and the tests)
│   │   ├── auth.ts          # access tokens, refresh token rotation
│   │   ├── routes/          # auth, workspaces, tasks, activity + notifications
│   │   ├── services.ts      # permission checks, batched user lookups, invite codes
│   │   ├── models.ts        # Mongoose schemas with indexes and validation
│   │   ├── socket.ts        # Socket.IO auth, rooms, Redis adapter
│   │   ├── presence.ts      # who is online (memory or Redis)
│   │   └── logger.ts, instrument.ts  # pino logs, Sentry
│   ├── test/                # API and realtime tests
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── pages/           # Auth, Workspaces, Dashboard, Profile
│   │   ├── components/dashboard/  # Nav, Sidebar, StatusCards, TaskBoard, TaskRow, MembersPanel
│   │   ├── hooks/useWorkspace.ts  # loading + live updates + task actions
│   │   ├── lib/api.ts       # HTTP client with silent token refresh
│   │   ├── contexts/        # auth, socket, toasts
│   │   └── utils/           # due dates, filters, progress (unit tested)
│   ├── nginx.conf
│   └── Dockerfile
├── e2e/                     # Playwright tests
├── docker-compose.yml
├── docs/screenshots/
└── .github/workflows/ci.yml
```

## ☁️ Deployment

- **Frontend (Vercel):** a static Vite build from `frontend`. `vercel.json` handles page routes. Set `VITE_BACKEND_URL`.
- **Backend (Render web service):** run `npm start` in `backend` (TypeScript runs through `tsx`, no build step), with `MONGO_URI` pointing at MongoDB Atlas. Set `JWT_SECRET` and `CLIENT_ORIGINS=https://to-do-collab.vercel.app`. Add `REDIS_URL` before running more than one instance.

## 🗺️ Roadmap

**Done**
- ✅ Workspaces with invite codes and owner controls
- ✅ Server-enforced task ownership
- ✅ Live updates, presence and notifications
- ✅ Analytics and activity history
- ✅ API, realtime, unit and Playwright tests in CI
- ✅ TypeScript backend with shared types
- ✅ Refresh-token sessions in httpOnly cookies
- ✅ Docker Compose, Redis scaling, structured logs and Sentry

**Planned**
- 🔲 Task comments and @mentions
- 🔲 Recurring tasks and reminders

## 🤝 Contributing

1. Fork the repository
2. Create a branch: `git checkout -b feature/your-feature`
3. Run the checks in [Testing](#-testing)
4. Commit your changes, push the branch and open a pull request

Found a bug or have an idea? [Open an issue](https://github.com/Sumistha-roy04/To_Do_Collab/issues).

## 📄 License

[MIT](LICENSE)

---

<div align="center">

Built by <a href="https://github.com/Sumistha-roy04">Sumistha Roy</a>

⭐ Star this repo if you found it useful!

</div>
