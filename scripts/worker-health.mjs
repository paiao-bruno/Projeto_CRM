#!/usr/bin/env node
/**
 * Healthcheck do worker: heartbeat "outbox" recente no PostgreSQL (não é garantia de job).
 * Sem senha em argv. Exit 0 se lastSeenAt < 30s.
 */
import pg from "pg";

const Client = pg.Client;

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL ausente");
  process.exit(1);
}

const maxAgeMs = Number(process.env.WORKER_HEALTH_MAX_AGE_MS ?? 30_000);
const client = new Client({ connectionString: url });

try {
  await client.connect();
  const { rows } = await client.query(
    `SELECT "lastSeenAt" FROM "WorkerHeartbeat" WHERE name = $1 LIMIT 1`,
    ["outbox"],
  );
  const seen = rows[0]?.lastSeenAt ? new Date(rows[0].lastSeenAt).getTime() : 0;
  if (!seen || Date.now() - seen > maxAgeMs) process.exit(1);
  process.exit(0);
} catch {
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}
