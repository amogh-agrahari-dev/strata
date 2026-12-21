import { bootstrapSql } from "./bootstrap";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("ERROR: DATABASE_URL is required to bootstrap a remote PostgreSQL database.");
    process.exit(1);
  }

  const isLocal = url.includes("localhost") || url.includes("127.0.0.1");
  const client = postgres(url, {
    max: 1,
    prepare: false,
    ssl: isLocal ? false : "require",
  });

  console.log(`Bootstrapping Strata schema (${bootstrapSql.length} statements)...`);
  for (const stmt of bootstrapSql) {
    await client.unsafe(stmt);
  }
  await client.end();
  console.log("✓ Database schema bootstrapped successfully.");
}

main().catch((err) => {
  console.error("Bootstrap failed:", err);
  process.exit(1);
});
