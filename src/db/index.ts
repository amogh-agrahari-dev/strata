import path from "node:path";
import fs from "node:fs";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import * as schema from "./schema";
import { bootstrapSql } from "./bootstrap";

export type AppDatabase = PgliteDatabase<typeof schema>;

declare global {
  // eslint-disable-next-line no-var
  var __strataDb: AppDatabase | undefined;
  // eslint-disable-next-line no-var
  var __strataDbInitPromise: Promise<AppDatabase> | undefined;
  // eslint-disable-next-line no-var
  var __strataPglite: PGlite | undefined;
}

async function initDatabase(): Promise<AppDatabase> {
  if (globalThis.__strataDb) {
    return globalThis.__strataDb;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const isLocal =
      databaseUrl.includes("localhost") ||
      databaseUrl.includes("127.0.0.1") ||
      databaseUrl.includes("@postgres:");
    const client = postgres(databaseUrl, {
      max: Number(process.env.DB_POOL_MAX ?? 10),
      prepare: false,
      idle_timeout: 20,
      ssl: isLocal ? false : "require",
    });
    const pgDb = drizzlePostgres(client, { schema }) as unknown as AppDatabase;

    // Fast-path check: only run full idempotent DDL bootstrap if schema is empty
    // Always run lightweight column upgrades on documents so existing deployments stay in sync
    try {
      const check = await client.unsafe(
        "SELECT to_regclass('public.users') AS exists"
      );
      const hasUsers = Boolean(check?.[0]?.exists);
      if (!hasUsers) {
        for (const stmt of bootstrapSql) {
          await client.unsafe(stmt);
        }
      } else {
        await client.unsafe(`
          ALTER TABLE documents ADD COLUMN IF NOT EXISTS parent_document_id TEXT;
          ALTER TABLE documents ADD COLUMN IF NOT EXISTS content TEXT NOT NULL DEFAULT '';
          ALTER TABLE documents ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT 'file-text';
          ALTER TABLE documents ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'draft';
          ALTER TABLE documents ADD COLUMN IF NOT EXISTS updated_by_id TEXT REFERENCES users(id) ON DELETE SET NULL;
        `);
      }
    } catch {
      for (const stmt of bootstrapSql) {
        await client.unsafe(stmt);
      }
    }

    globalThis.__strataDb = pgDb;
    return pgDb;
  }

  // Zero-config embedded PostgreSQL (PGlite) persisted to .data/pglite
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });

  const pgClient = globalThis.__strataPglite ?? new PGlite(dataDir);
  globalThis.__strataPglite = pgClient;
  await pgClient.waitReady;

  for (const stmt of bootstrapSql) {
    await pgClient.exec(stmt);
  }

  const localDb = drizzlePglite(pgClient, { schema });
  globalThis.__strataDb = localDb;
  return localDb;
}

export async function getDb(): Promise<AppDatabase> {
  if (globalThis.__strataDb) return globalThis.__strataDb;
  if (!globalThis.__strataDbInitPromise) {
    globalThis.__strataDbInitPromise = initDatabase().catch((err) => {
      globalThis.__strataDbInitPromise = undefined;
      throw err;
    });
  }
  return globalThis.__strataDbInitPromise;
}

export { schema };
