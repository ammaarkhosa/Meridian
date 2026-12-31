import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { env } from "@/lib/env";

export type SystemStatus = {
  database: { ok: boolean; latencyMs: number | null; serverVersion: string | null };
  authSchema: { ok: boolean };
  checkedAt: string;
};

/**
 * Server-only database and schema health probe.
 * Omits Postgres version banner in production to prevent server fingerprinting.
 */
export async function getSystemStatus(): Promise<SystemStatus> {
  const startedAt = performance.now();
  try {
    const result = await db.execute<{ version: string; users_table: string | null }>(
      sql`select current_setting('server_version') as version, to_regclass('public.users')::text as users_table`,
    );
    const row = result.rows[0];
    return {
      database: {
        ok: true,
        latencyMs: Math.round(performance.now() - startedAt),
        serverVersion: env.NODE_ENV === "production" ? null : (row?.version ?? null),
      },
      authSchema: { ok: Boolean(row?.users_table) },
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return {
      database: { ok: false, latencyMs: null, serverVersion: null },
      authSchema: { ok: false },
      checkedAt: new Date().toISOString(),
    };
  }
}
