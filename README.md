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
| Backend | Node.js, Express, Mongoose, JSON Web Tokens, bcryptjs, express-rate-limit |
| Realtime | Socket.IO rooms per workspace and per user |
| Data | MongoDB |
| Testing and tooling | node:test + supertest, Vitest, GitHub Actions |
| Hosting | Vercel (frontend), Render (API), MongoDB Atlas |

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React + Vite SPA]
  end
  subgraph Server[Node.js backend]
    API[Express REST API]
    RT[Socket.IO]
  end
  DB[(MongoDB)]

  UI -- "REST /api (JWT)" --> API
  UI <-- "live events" --> RT
  API --> DB
  API -- "emit to workspace / user rooms" --> RT
```

Every REST write emits an event into a `workspace:<id>` room (and `user:<id>` for personal notifications), so all open tabs update without polling.

## 🧠 Engineering notes

- **Authorization in one place.** `getMemberWorkspace` and `getOwnedWorkspace` guard every route, and the tests check that non-members get `403` on every read and write.
- **No N+1 queries.** Lists of tasks or members load their users with one `$in` query instead of one query per row.
- **Safe failures.** Async errors go to one error handler, so a bad request returns a clean `4xx`/`500` instead of crashing the process. Inputs (priority, dates, avatar images) are validated.
- **Security basics.** Login tokens expire, the server warns if `JWT_SECRET` is missing in production, login and signup are rate limited, and CORS can be locked to your frontend with `CLIENT_ORIGINS`.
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

## 🔐 Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| backend | `MONGO_URI` | MongoDB connection string |
| backend | `JWT_SECRET` | Secret for signing login tokens (always set in production) |
| backend | `JWT_EXPIRES_IN` | Token lifetime, default `7d` |
| backend | `CLIENT_ORIGINS` | Comma-separated allowed frontend URLs. Empty allows all |
| frontend | `VITE_BACKEND_URL` | Backend URL in production, e.g. `https://your-api.onrender.com` |
| backend | `PORT` | API port, default `5001` |

## 💡 Usage

1. Register, create a workspace and copy its invite code.
2. In a private window, register a second account and join with the code.
3. Add a task in one window and watch it appear in the other.
4. Try to complete the other person's task: only its author can.

## 🔌 API reference

| Method | Path | Notes |
| --- | --- | --- |
| `POST` | `/api/auth/register`, `/api/auth/login` | returns `{ token, user }` |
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
cd backend && npm test     # 24 API tests against a real MongoDB (MONGO_URI_TEST)
cd frontend && npm test    # 12 unit tests for the due-date logic (Vitest)
```

GitHub Actions runs both suites, a production build and `npm audit` on every pull request and every push to `main` or `dev`.

## 📁 Project structure

```
To_Do_Collab/
├── backend/
│   ├── server.js            # starts HTTP + Socket.IO
│   ├── src/
│   │   ├── app.js           # Express app factory (used by the server and the tests)
│   │   ├── routes/          # auth, workspaces, tasks, activity + notifications
│   │   ├── services.js      # permission checks, batched user lookups, invite codes
│   │   ├── models.js        # Mongoose schemas with indexes and validation
│   │   └── socket.js        # presence + rooms
│   └── test/                # API tests
├── frontend/src/
│   ├── pages/               # Auth, Workspaces, Dashboard, Profile
│   ├── components/          # modals, activity feed, analytics
│   ├── contexts/            # auth, socket, toasts
│   └── utils/dates.ts       # time-zone safe due-date logic
├── docs/screenshots/
└── .github/workflows/ci.yml
```

## ☁️ Deployment

- **Frontend (Vercel):** a static Vite build from `frontend`. `vercel.json` handles page routes. Set `VITE_BACKEND_URL`.
- **Backend (Render web service):** run `npm start` in `backend`, with `MONGO_URI` pointing at MongoDB Atlas. Set `JWT_SECRET` and `CLIENT_ORIGINS`.

## 🗺️ Roadmap

**Done**
- ✅ Workspaces with invite codes and owner controls
- ✅ Server-enforced task ownership
- ✅ Live updates, presence and notifications
- ✅ Analytics and activity history
- ✅ API and unit tests in CI

**Planned**
- 🔲 Playwright test for two people using the board together
- 🔲 Split the dashboard page into smaller components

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
