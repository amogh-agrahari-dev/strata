# Deploying Strata

## Recommended (Easiest): Railway + Built-in PostgreSQL (or Neon)

Why **Railway** (or **Render**) instead of serverless Vercel right now?
- Strata uses a **persistent Node.js SSE real-time hub** (`src/lib/realtime/hub.ts`) for live canvas cursors, presence rings, and cross-tab sync.
- Running as a single persistent server means **real-time collaboration works immediately with zero extra services** (no Liveblocks/Redis needed yet).
- File uploads (`UPLOAD_DIR`) persist cleanly on a Railway/Render Volume.

---

### Option A: Railway (Fastest — ~5 minutes)

1. Push this repo to **GitHub**.
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
3. In the same Railway project, click **+ New** → **Database** → **Add PostgreSQL**.
4. Open your **Strata web service** → **Variables** and add:
   - `DATABASE_URL` → `${{Postgres.DATABASE_URL}}` (Railway injects this automatically when linked)
   - `SESSION_SECRET` → any long random string (`openssl rand -hex 32`)
   - `NEXT_PUBLIC_APP_URL` → your public HTTPS URL (e.g. `https://strata-production.up.railway.app`)
   - `UPLOAD_DIR` → `/data/uploads`
5. *(Recommended for persistent file uploads)* Open **Volumes** → **Add Volume** mounted at `/data`.
6. Deploy. On first boot, Strata automatically creates all tables, foreign keys, and indexes if the database is empty.
7. Verify health at `https://your-app-url/api/health` → should return `{ "ok": true, "database": "postgres" }`.

---

### Option B: Render + Neon PostgreSQL (Free Tier Friendly)

1. Create a free PostgreSQL database at [neon.tech](https://neon.tech) and copy the connection string (`postgresql://...?sslmode=require`).
2. Push this repo to **GitHub**.
3. On [render.com](https://render.com) → **New** → **Web Service** → select your repo.
   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start`
   - Health Check Path: `/api/health`
4. Add environment variables:
   - `DATABASE_URL` → your Neon connection string
   - `SESSION_SECRET` → random 32+ char string
   - `NEXT_PUBLIC_APP_URL` → `https://your-service.onrender.com`
5. Deploy!

---

### Option C: Vercel + Neon (If You Prefer Vercel)

Strata works on Vercel with **Neon PostgreSQL**, with two caveats to keep in mind:
1. **Real-time SSE cursors** won't share memory across serverless function instances. For multi-user live cursors on Vercel, upgrade `src/lib/realtime/hub.ts` to Liveblocks or Upstash Redis Pub/Sub.
2. **Uploaded files** require S3 / Cloudflare R2 / Vercel Blob (serverless disks are read-only).

---

### Useful Database Commands

```bash
# Manually bootstrap schema on a remote Postgres / Neon database
DATABASE_URL="postgresql://..." npm run db:bootstrap

# Push Drizzle schema changes during development
DATABASE_URL="postgresql://..." npm run db:push

# Inspect tables visually in browser
DATABASE_URL="postgresql://..." npm run db:studio
```

> **Note on local data:** Your local embedded database lives in `.data/pglite/` and is gitignored. It will **not** automatically copy to production — start fresh on Neon/Railway and register your account (or copy data later via `pg_dump` / `psql`).
