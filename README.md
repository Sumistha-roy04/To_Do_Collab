# TaskBoard: a real-time shared to-do board

[![CI](https://github.com/Sumistha-roy04/To_Do_Collab/actions/workflows/ci.yml/badge.svg)](https://github.com/Sumistha-roy04/To_Do_Collab/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-realtime-010101?logo=socket.io)
![License](https://img.shields.io/badge/license-MIT-blue)

**Live demo:** https://to-do-collab.vercel.app

TaskBoard is a to-do app for groups: flatmates, project teams, study circles.
Everyone owns their own list, but the whole group sees everyone's progress live.
You can tick off your tasks; you can only *watch* your friends tick off theirs.

![Dashboard](docs/screenshots/dashboard.png)

| Analytics | Mobile |
| --- | --- |
| ![Analytics view](docs/screenshots/analytics.png) | <img src="docs/screenshots/mobile.png" alt="Mobile view" width="260"> |

## Features

- **Workspaces with invite codes.** Create a workspace, share a code like `STUD-4K9Z`, friends join in one step. The owner can rename it, rotate the code, remove members or delete it.
- **Own-your-tasks permissions.** Every member can read every task; only the author can edit, complete or delete it. This is enforced on the server, not just hidden in the UI.
- **Real-time sync.** Task changes, joins, removals and who is online are pushed over Socket.IO. A removed member is dropped from the live room immediately.
- **Date-wise board.** Tasks are grouped into Overdue, Today, Tomorrow, Upcoming and No date, with a calendar filter.
- **Analytics.** Assigned vs completed per day, week or month, for you or the whole group.
- **Activity history and notifications.** Every create, edit, complete and delete is logged per workspace.
- **Search, filters, profiles with avatars, responsive layout.**

## Architecture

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

Every REST write emits an event into a `workspace:<id>` room (and `user:<id>` for personal
notifications), so all open tabs update without polling.

```
backend/
  server.js            # starts HTTP + Socket.IO
  src/app.js           # Express app factory (used by the server and the tests)
  src/routes/          # auth, workspaces, tasks, activity + notifications
  src/services.js      # permission checks, batched user lookups, invite codes
  src/models.js        # Mongoose schemas with indexes and validation
  src/socket.js        # presence + rooms
  test/                # API tests (node:test + supertest + real MongoDB)
frontend/
  src/pages/           # Auth, Workspaces, Dashboard, Profile
  src/components/      # modals, activity feed, analytics
  src/contexts/        # auth, socket, toasts
  src/utils/dates.ts   # time-zone safe due-date logic (unit tested)
```

## Engineering notes

- **Authorization in one place.** `getMemberWorkspace` and `getOwnedWorkspace` guard every route, and the tests check that non-members get `403` on every read and write.
- **No N+1 queries.** Lists of tasks or members load their users with one `$in` query instead of one query per row.
- **Safe failures.** Async errors go to one error handler, so a bad request returns a clean `4xx`/`500` instead of crashing the process. Inputs (priority, dates, avatar images) are validated.
- **Security basics.** Login tokens expire, the server warns if `JWT_SECRET` is missing in production, login and signup are rate limited, and CORS can be locked to your frontend with `CLIENT_ORIGINS`.
- **Time zones.** Due dates are plain `YYYY-MM-DD` strings compared in local time, so a task due "today" is never shown as overdue late in the evening.

## Run it locally

You need Node.js 20+ and MongoDB (local, Docker or a free Atlas cluster).

```bash
# 0. MongoDB (skip if you use Atlas)
docker run -d --name mongo -p 27017:27017 mongo:7

# 1. Backend: http://localhost:5001
cd backend
cp .env.example .env        # set MONGO_URI and JWT_SECRET
npm install
npm run dev

# 2. Frontend: http://localhost:5173 (proxies /api to the backend)
cd frontend
npm install
npm run dev
```

### Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| backend | `MONGO_URI` | MongoDB connection string |
| backend | `JWT_SECRET` | Secret for signing login tokens (always set in production) |
| backend | `JWT_EXPIRES_IN` | Token lifetime, default `7d` |
| backend | `CLIENT_ORIGINS` | Comma-separated allowed frontend URLs. Empty allows all |
| frontend | `VITE_BACKEND_URL` | Backend URL in production, e.g. `https://your-api.onrender.com` |

## Tests

```bash
cd backend && npm test     # 24 API tests against a real MongoDB (MONGO_URI_TEST)
cd frontend && npm test    # 12 unit tests for the due-date logic (Vitest)
```

GitHub Actions runs both suites, a production build and `npm audit` on every push and pull request.

## API overview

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
| `GET` | `/api/health` | liveness + database status |

## Deployment

The frontend is a static Vite build on Vercel (`frontend/vercel.json` handles SPA routes).
The backend runs on Render as a Node web service with `npm start`, pointed at MongoDB Atlas.

## License

MIT, see [LICENSE](LICENSE).
