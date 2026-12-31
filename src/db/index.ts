import "server-only";

import dns from "node:dns";

import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

import { env } from "@/lib/env";

import * as schema from "./schema";

// Prefer IPv4 on dual-stack hosts so broken IPv6 routes do not stall WebSocket connects.
dns.setDefaultResultOrder("ipv4first");

/**
 * Neon serverless driver over WebSockets (Node 22+ provides a global WebSocket).
 * Supports interactive transactions over the pooled DATABASE_URL and reuses a
 * global singleton pool across dev HMR reloads and warm serverless invocations.
 */
const globalForDb = globalThis as unknown as { meridianPool?: Pool };

const pool =
  globalForDb.meridianPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    max: 10,
  });

globalForDb.meridianPool = pool;

export const db = drizzle({ client: pool, schema, casing: "snake_case" });

export type Database = typeof db;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
