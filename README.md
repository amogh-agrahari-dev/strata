# Strata

**A collaborative visual planning and project execution platform** that connects infinite-canvas system planning, deeply nested goal hierarchies, dependency-aware task execution, and team documentation into one unified source of truth.

Instead of keeping diagrams in Miro, docs in Notion, and execution in Jira/Linear as disconnected copies, every Goal, Task, Milestone, and Document block placed on a Strata canvas is backed by the real database entity — updating a task updates its canvas block, recalculates parent goal progress, and refreshes the project dashboard and timeline automatically.

---

## Key Features

### Infinite Visual Canvas (Multi-Board)
- **Multiple independent boards per project** (e.g. Roadmap, System Architecture, Frontend, Backend, Database) with create, rename, duplicate, delete, and instant board switching.
- **Rich block system:** Goal, Task, Note, Decision, Document, Milestone, Diagram (rectangles, circles, diamonds, cylinders, queues), and Resource blocks.
- **System architecture tooling:** 13 architecture component presets, 3 starter blueprints, 4-way loose connection handles, Connect mode (`C`), quick-spawn (`+`), BFS `Tidy` auto-layout, protocol edge presets, bidirectional/animated edges, and inline edge labels.
- **Figma-style frames & canvas controls:** collapsible frames/sections, multi-select, marquee select, resize, undo/redo, snap-to-grid, minimap, keyboard shortcuts, and context menus.
- **Named snapshots & visual-only restore:** save manual/versioned snapshots, compare changes, and restore a previous board layout without reverting live task statuses or completed project data.

### Nested Goals & Dependency Engine
- **Unlimited practical goal nesting** (Goals → Sub-goals → Nested sub-goals → Tasks).
- **Automatic progress rollup** from descendant goals and tasks, with optional manual progress override.
- **Bidirectional Goal ↔ Canvas navigation:** jump from any goal to its exact canvas node (pan, zoom, highlight, and inspect) — or automatically place a goal along with all connected sub-goals onto any board.
- **Real execution dependencies:** `Finish-to-Start`, `Start-to-Start`, `Finish-to-Finish`, and `Start-to-Finish` relationships for both goals and tasks, mandatory blocking enforcement (`409` on blocked task starts), automatic unblocking when prerequisites complete, and **DFS circular-dependency prevention**.

### Execution, Collaboration & Docs
- **Workspaces & RBAC:** personal and team workspaces, email invitations, live user typeahead invite picker, and 5 roles (`Owner`, `Admin`, `Project Manager`, `Member`, `Viewer`).
- **Real-time collaboration:** live cursors, presence indicators, selection outlines, and cross-user updates powered by **Liveblocks WebSockets** (with automatic fallback to an in-memory **SSE hub** when Liveblocks keys are unset).
- **Task management:** Backlog / To Do / In Progress / In Review / Completed with checklists, effort estimates, Kanban, Table, Calendar, and List views, plus a personal **My Tasks** hub.
- **Interactive Gantt Timeline:** goals, sub-goals, tasks, milestones, and dependencies across day/week/month/quarter views.
- **Team Workload & Capacity:** effort-based utilization tracking (separating estimated vs unestimated work), overloaded/available status, and inline task reassignment.
- **Project Docs & File Storage:** Confluence/Jira-style rich document editor with templates (*Blank Document*, *Project Brief / PRD*, *Technical Architecture Spec*, *Meeting Notes*, *Release Checklist*) + HTML sanitization, and authenticated file attachments backed by **Appwrite Cloud Storage** (with local disk fallback).
- **Comments, `@mentions`, Notifications, Activity Feed & Global Search** across projects, goals, tasks, documents, comments, and members.
- **Light & dark themes** with a custom design system and responsive layouts.

---

## How It Fits Together

```mermaid
flowchart LR
    U["Browser (Next.js App Router + React Flow)"]
    API["Next.js Route Handlers (76 endpoints, RBAC)"]
    DB[("PostgreSQL (Neon / PGlite) + Drizzle ORM")]
    LB["Liveblocks WebSockets (or SSE fallback)"]
    AW["Appwrite Cloud Storage (or local disk)"]

    U -->|REST + Cookies| API
    API --> DB
    API -->|Event relay| LB
    U <-->|Cursors, presence & events| LB
    API -->|Proxy auth downloads| AW
```

- **Single source of truth:** canvas nodes reference stable entity IDs (`goal`, `task`, `milestone`, `document`) stored in PostgreSQL. Moving/resizing a node never alters the underlying project data.
- **Health endpoint:** `GET /api/health` reports live status for `database`, `storage`, and `realtime`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| Styling & UI | Tailwind CSS v4, Lucide Icons, Framer Motion, Bricolage Grotesque & Geist |
| Canvas | React Flow (`@xyflow/react` v13) + Zustand |
| Database | PostgreSQL (Neon in production, embedded PGlite fallback locally) + Drizzle ORM |
| Real-time | Liveblocks (`@liveblocks/client`, `@liveblocks/node`) + built-in SSE fallback |
| File Storage | Appwrite Cloud Storage REST API + local disk fallback |
| Auth & Validation | DB-backed SHA-256-hashed opaque session cookies, Zod v4 |

---

## Getting Started Locally

### Prerequisites
- Node.js **22+** (Node 20+ supported)
- npm

### 1. Clone & install

```bash
git clone https://github.com/amogh-agrahari-dev/strata.git
cd strata
npm install
```

### 2. Configure environment (optional for local dev)

Create a `.env` file in the project root. Strata runs **zero-config locally** using embedded PostgreSQL (PGlite in `.data/pglite/`), local disk uploads (`.data/uploads/`), and the built-in SSE hub if you leave external service keys unset.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Production | PostgreSQL connection string (e.g. Neon `postgresql://...?sslmode=require`). Leave unset locally for embedded PGlite. |
| `NEXT_PUBLIC_APP_URL` | Yes (prod) | Public URL (e.g. `http://localhost:3000` locally, `https://your-app.vercel.app` in prod — enables `Secure` cookies and builds invite links). |
| `LIVEBLOCKS_SECRET_KEY` | Optional | Enables Liveblocks WebSockets & server event relay (recommended for Vercel). |
| `NEXT_PUBLIC_LIVEBLOCKS_PUBLIC_KEY` | Optional | Liveblocks public key. |
| `APPWRITE_ENDPOINT` | Optional | Appwrite API endpoint (e.g. `https://cloud.appwrite.io/v1` or regional `https://fra.cloud.appwrite.io/v1`). |
| `APPWRITE_PROJECT_ID` | Optional | Appwrite project ID. |
| `APPWRITE_BUCKET_ID` | Optional | Appwrite storage bucket ID (can remain private — served through `/api/files/[fileId]` with RBAC checks). |
| `APPWRITE_API_KEY` | Optional | Server API key scoped to `files.read` and `files.write`. |
| `UPLOAD_DIR` | Optional | Custom local directory for file uploads when Appwrite is not configured. |
| `DB_POOL_MAX` | Optional | Max PostgreSQL connection pool size (defaults to `10`). |

### 3. Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), register an account, and create your first workspace and project. Schema tables, foreign keys, and indexes are created automatically on first boot.

---

## Scripts

```bash
npm run dev          # Start development server
npm run build        # Create production build
npm run start        # Start production server
npm run lint         # Run ESLint
npm run db:bootstrap # Manually bootstrap schema on a remote Postgres / Neon DB
npm run db:push      # Push Drizzle schema changes
npm run db:studio    # Inspect tables with Drizzle Studio
```

---

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed instructions covering **Vercel + Neon + Liveblocks + Appwrite**, **Render + Neon**, and **Railway**.

- **Vercel:** import this repository, configure the environment variables above (set `NEXT_PUBLIC_APP_URL` to your `https://*.vercel.app` domain), and deploy. [`vercel.json`](./vercel.json) pins serverless functions to `sin1` (Singapore) — adjust the region if your database lives elsewhere.
- **Render:** [`render.yaml`](./render.yaml) is included for blueprint deployment.
- **Docker:** [`Dockerfile`](./Dockerfile) builds and runs the production Next.js server on port `3000`.
- **Verify:** visit `/api/health` after deploy to confirm database, storage, and realtime adapters are active:

```json
{
  "ok": true,
  "database": "postgres",
  "storage": "appwrite",
  "realtime": "liveblocks"
}
```

---

## Project Structure

```text
src/
├── app/
│   ├── (app)/              # Authenticated dashboard, projects, my-tasks, shared, team, settings
│   ├── api/                # 76 REST route handlers (auth, workspaces, projects, boards, canvas, goals, tasks, docs, files, liveblocks-auth, health)
│   ├── invite/[token]/     # Workspace invitation acceptance flow
│   ├── login/ & register/  # Authentication pages
│   └── globals.css         # Design tokens and frozen canvas scope
├── components/
│   ├── dashboard/          # Workspace overview and project creation
│   ├── layout/             # Sidebar shell, search modal, notifications
│   ├── project/
│   │   ├── canvas/         # React Flow engine, arch palette/presets, nodes, edges, inspector, snapshots
│   │   ├── documents/      # Rich document editor, templates, file browser
│   │   ├── goals/          # Hierarchical goal tree & detail views
│   │   ├── tasks/          # Kanban, table, calendar, and list views
│   │   ├── timeline/       # Gantt roadmap view
│   │   ├── workload/       # Team capacity & reassignment view
│   │   └── activity/       # Project activity feed
│   └── ui/                 # Shared UI primitives
├── db/                     # Drizzle schema (25 tables), Neon/PGlite client, idempotent bootstrap
└── lib/
    ├── auth/               # Session tokens & RBAC permissions
    ├── domain/             # Progress rollup, dependency engine, queries, activity/notifications
    ├── realtime/           # Liveblocks client/server hub + SSE fallback
    ├── storage/            # Appwrite REST storage adapter + local disk fallback
    └── sanitize.ts         # HTML sanitizer for rich project docs
```

---

## License

This project is private / portfolio software unless otherwise specified by the repository owner.
