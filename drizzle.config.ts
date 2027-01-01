import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

// Load `.env*` files with the same precedence rules Next.js uses.
loadEnvConfig(process.cwd());

// Drizzle Kit runs DDL (migrations, push, studio). Prefer Neon's direct
// (unpooled) endpoint for that; fall back to DIRECT_URL or the pooled URL if not provided.
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DIRECT_URL || process.env.DATABASE_URL;

if (!url) {
  throw new Error(
    "Missing DATABASE_URL_UNPOOLED, DIRECT_URL, or DATABASE_URL. Add it to .env.local (see .env.example).",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
