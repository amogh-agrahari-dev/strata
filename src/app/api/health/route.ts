import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { getActiveStorageProvider } from "@/lib/storage";
import { isLiveblocksEnabled } from "@/lib/realtime/hub";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({
      ok: true,
      database: process.env.DATABASE_URL ? "postgres" : "pglite",
      storage: getActiveStorageProvider(),
      realtime: isLiveblocksEnabled() ? "liveblocks" : "sse",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[Healthcheck Error]", err);
    return NextResponse.json(
      { ok: false, error: "Database connection failed" },
      { status: 503 }
    );
  }
}
