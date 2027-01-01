# Meridian

[![Meridian checks](https://github.com/ammaarkhosa/Meridian/actions/workflows/checks.yml/badge.svg)](https://github.com/ammaarkhosa/Meridian/actions/workflows/checks.yml)

Meridian brings project schedules, task boards, client records, time tracking and approvals into one workspace for service teams. The public demo lets you explore a sample project without creating an account.

![Meridian product tour showing five projects on a six-week timeline](./docs/product-tour.png)

[Open the live site](https://meridian-lake-five.vercel.app) · [Run locally](#local-development) · [Explore the architecture](docs/route-map.md) · [Report a security issue](SECURITY.md)

## Architecture

The Next.js 16 App Router renders React 19 pages and exposes five HTTP handlers. Better Auth manages sessions. Workspace membership and project assignments determine access. Server Actions validate input with Zod and call domain services that use Drizzle ORM with Neon PostgreSQL.

| Workflow                | What you can do                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------- |
| Projects and clients    | Track proposals, staff projects and review scheduled delivery.                      |
| Tasks and milestones    | Assign tasks, track dependencies and move work through a board.                     |
| Time and finance        | Log hours, review expenses and compare spending with project budgets.               |
| Documents and approvals | Version deliverables, request approval and share work through the client portal.    |
| Operations              | Manage team access, review activity, export reports and configure automation rules. |

See the [route, schema and business logic map](docs/route-map.md) for access boundaries, limits and the nine migrations. The [design guide](DESIGN.md) covers motion, navigation and accessibility.

### Global search

Open search with **Ctrl+K** or **Cmd+K** in a workspace. The [search service](src/server/services/search.service.ts) checks membership and ranks matching projects, tasks, clients, documents and approvals. It returns up to six results per group. English full-text search finds matching words, while trigram similarity and substring matching help with partial names and keys.

[Migration 0008](drizzle/0008_global_search_trgm.sql) enables `pg_trgm` and adds GIN indexes for text and trigram matching. The migration role needs permission to enable that extension. If you change searchable fields, update both the query expressions and the indexes in a new migration.

## Local Development

### Prerequisites

- Node.js 24 (used in CI)
- pnpm 12.30.1, pinned in `package.json`
- A Neon PostgreSQL project (both **pooled** and **direct/unpooled** connection strings)

### Setup

```bash
# 1. Clone the public repository and install the locked dependencies
git clone https://github.com/ammaarkhosa/Meridian.git
cd Meridian
pnpm install --frozen-lockfile

# 2. Configure local environment (never commit .env.local)
test -e .env.local || cp .env.example .env.local
```

On Windows PowerShell, use `if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }` for step 2. Keep credentials in the local file. Use a separate development database.

Use credentials for the same Neon database and branch in both connection strings. Keep the SSL parameters Neon supplies. Replace the template values before running migrations.

| Variable                | Purpose                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Neon **pooled** (`-pooler`) connection string used at runtime by Next.js & Better Auth                    |
| `DATABASE_URL_UNPOOLED` | Neon **direct** (no `-pooler`) connection string used by Drizzle Kit DDL migrations                       |
| `BETTER_AUTH_SECRET`    | Random 32+ char secret (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`) |
| `BETTER_AUTH_URL`       | Public origin serving `/api/auth` (e.g., `http://localhost:3000` locally)                                 |
| `NEXT_PUBLIC_APP_URL`   | Public web origin used for metadata, sitemap, and client links                                            |
| `OPENAI_API_KEY`        | _(Optional)_ Enables external summaries. Omit the key for local summaries.                                |
| `OPENAI_MODEL`          | _(Optional)_ OpenAI model ID (defaults to `gpt-4o-mini`)                                                  |

The [runtime pool](src/db/index.ts) uses `DATABASE_URL`. In [Drizzle Kit](drizzle.config.ts), `DATABASE_URL_UNPOOLED` serves the role often called `DIRECT_URL`. Set `DATABASE_URL_UNPOOLED` explicitly. Drizzle Kit falls back to `DATABASE_URL` when it is missing.

Set both app origins to `http://localhost:3000` for local development. Keep secrets out of `NEXT_PUBLIC_*` and `VITE_*` variables.

```bash
# 3. Apply migrations to the development branch
pnpm db:migrate

# 4. Run development server
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Select **Explore demo** for the sample timeline, board, pipeline, sign-off and search. Signed-in visitors go directly to their workspace. To restart an existing checkout, run `pnpm dev` from the project folder.

Leave `OPENAI_API_KEY` unset to keep summaries local. A deployment operator can enable the optional provider. Only numeric summaries and a fixed scope label go to the provider. Do not supply a key for tests.

### Verification Commands

```bash
pnpm test         # Validation, permissions, duplicate handling and search regressions
pnpm check        # ESLint + Next.js typegen + tsc --noEmit + Prettier check
pnpm build        # Production Turbopack build (strict TypeScript, zero ignored errors)
pnpm db:check     # Verify Drizzle schema & migration snapshot consistency
```

### Browser verification

Use an isolated disposable database with migrations applied and Chrome installed. Set both app origins to `http://127.0.0.1:3321` before building, then run `pnpm exec next start --hostname 127.0.0.1 --port 3321`. In a second terminal set `MERIDIAN_DISPOSABLE_QA=1` and run `pnpm test:browser`. The suite creates a unique account and sample workspace on each run. Discard the database afterward. Screenshots stay under the ignored `.qa-local/screens` directory.

## Project Layout

```text
DESIGN.md               # Single source of UI truth (OKLCH ladder, typography, motion rules)
drizzle/                # Committed SQL migrations & snapshots (0000–0008, incl. pg_trgm search)
public/
  .well-known/          # Android Digital Asset Links (assetlinks.json) for Google Play TWA
  icons/                # Static PNG icons (192, 512, maskable-512, apple-touch-icon)
src/
  app/                  # Next.js App Router pages, legal routes, manifest, SEO, and API routes
  components/           # Brand mark, Motion primitives, providers, and shadcn/ui components
  db/                   # Neon singleton Pool + Drizzle schema modules
  features/             # Domain UI components and Server Actions
  lib/                  # Validated server env, formatting helpers, and Zod schemas
  server/               # Server-only auth config, RBAC permissions, and domain services
```

## Android and Google Play

The web project provides a [manifest](src/app/manifest.ts), icons and Digital Asset Links for a Trusted Web Activity (TWA). The signed Android package is a separate build.

1. Deploy the site on the HTTPS origin your Android app will open. Check that `/manifest.webmanifest` and the icons load.
2. Replace the sample package name and **all-zero fingerprint** in [assetlinks.json](public/.well-known/assetlinks.json) with the application's package name and the SHA-256 fingerprint of its Play App Signing certificate. Keep the signing key private.
3. Confirm `/.well-known/assetlinks.json` returns HTTP 200 and JSON without a login or redirect. Test the signed app on a device before release.
4. Review the [launch checklist](LAUNCH_CHECKLIST.md) for privacy, Data Safety, account deletion and internal testing.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes. Use [SECURITY.md](SECURITY.md) to report security issues privately. Public source is provided for review. No open-source license has been granted.
