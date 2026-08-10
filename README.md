# TaskBoard — Collaborative To-Do List App

A full-stack real-time collaborative task management app where friends can share task lists.

## Quick Start

### Backend (Terminal 1)
```bash
cd backend
npm install
npm start
# Runs on http://localhost:5001
```

### Frontend (Terminal 2)
```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173
```

## Features

- 🔐 **Auth** — Register, login, JWT sessions
- 👤 **Profiles** — Display name, avatar, bio
- 🏠 **Workspaces** — Create, join via invite code
- ✅ **Task Management** — Create, edit, delete, toggle (own tasks only)
- 👀 **Shared Viewing** — See all members' tasks (read-only for others)
- ⚡ **Real-time** — Socket.IO live updates across all members
- 🔍 **Search** — Search across all tasks and members
- 🔔 **Notifications** — Member joins, removals, workspace changes
- 📊 **Progress** — Per-member completion stats and overall progress
- 🎯 **Filtering** — By priority, category, member, status
- 📅 **Due dates** — With overdue/soon visual indicators
- 📱 **Responsive** — Mobile, tablet, desktop layouts

## Tech Stack

- **Frontend**: React + Vite + TypeScript + Tailwind CSS + React Router + Axios + Socket.IO client
- **Backend**: Node.js + Express + Socket.IO + JWT + bcrypt + JSON file persistence
