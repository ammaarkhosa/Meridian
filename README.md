# Meridian

[![Meridian checks](https://github.com/ammaarkhosa/Meridian/actions/workflows/checks.yml/badge.svg)](https://github.com/ammaarkhosa/Meridian/actions/workflows/checks.yml)

Meridian brings project schedules, task boards, client records, time tracking and approvals into one workspace for service teams. The public demo lets you explore a sample project without creating an account.

![Meridian product tour showing five projects on a six-week timeline](./docs/product-tour.png)

[Open the live site](https://meridian-lake-five.vercel.app) · [Run locally](#local-development) · [Explore the architecture](docs/route-map.md) · [Report a security issue](SECURITY.md)

## Core Architecture

- **Framework:** Next.js 16 (App Router, Cache Components, Partial Prefetching, Turbopack), React 19, TypeScript (`strict: true`).
- **Database:** Neon Serverless PostgreSQL (`@neondatabase/serverless` WebSocket `Pool` singleton with pooled runtime URL + direct DDL URL) and Drizzle ORM / Drizzle Kit (25 relational tables + `pg_trgm`/`tsvector` GIN search indexes across 9 migrations `0000`–`0008`).
- **Authentication & RBAC:** Better Auth with email/password, HttpOnly session cookies, password-verified in-app account deletion (`POST /api/account/delete`), and 5-tier workspace permissions (`owner`, `admin`, `manager`, `member`, `client`).
- **Validation, Search & Security:** End-to-end Zod schemas, hybrid `tsvector` + `pg_trgm` Global Search (`GET /api/search`), per-process rate limiting on sensitive APIs, environment-aware security headers (CSP, production-only HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`), formula-safe CSV exports, and server-side multi-tenant ownership checks on every read and mutation.
- [Interface and motion](./DESIGN.md) use Tailwind, Radix, Geist and a pine palette. The public tour uses GSAP and Lenis. The workspace has keyboard search, project timelines, motion preferences and mobile navigation.

See the [route, schema and business logic map](./docs/route-map.md) for permission boundaries and operating limits.

## Product Modules

1. **Identity, Workspaces & Audit Trail** — Multi-org switcher, `Ctrl+K` command palette, team invitations, 5-tier RBAC, immutable `activity_logs`, profile & security settings, and permanent account deletion.
2. **Clients & Projects** — Client CRM directory, project portfolio, health/priority/billing models, project member allocations, and hourly rate overrides.
3. **Tasks, Kanban & Milestones** — Sequential `<KEY>-<n>` tasks, 1-level subtasks, DFS cycle-checked dependencies, drag-and-drop Kanban board, and milestone progress roll-ups.
4. **Time Tracking, Budgets & Expenses** — Persistent live stopwatch, automatic rate snapshotting, billable utilization, expense ledgers, manager approvals, and live budget burn bars.
5. **Documents, Approvals & Notifications** — Immutable versioned documents (`v1`, `v2`, ...) with forward-only version restore, client-shared visibility scoping, structured approval sign-offs with document status sync, and in-app notification bell.
6. **Reports, Workflow Automation, Client Portal & Insights** — Live PostgreSQL analytics, 14-day velocity & burn charts, authenticated CSV exports (`/api/w/[slug]/reports/export`), event-driven automation rules + execution logs, scoped Client Portal (`/w/[slug]/portal`), and persisted executive briefs (built-in deterministic engine or optional OpenAI provider).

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

Set these variables in `.env.local`.

| Variable                | Purpose                                                                                                   |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Neon **pooled** (`-pooler`) connection string used at runtime by Next.js & Better Auth                    |
| `DATABASE_URL_UNPOOLED` | Neon **direct** (no `-pooler`) connection string used by Drizzle Kit DDL migrations                       |
| `BETTER_AUTH_SECRET`    | Random 32+ char secret (`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`) |
| `BETTER_AUTH_URL`       | Public origin serving `/api/auth` (e.g., `http://localhost:3000` locally)                                 |
| `NEXT_PUBLIC_APP_URL`   | Public web origin used for metadata, sitemap, and client links                                            |
| `OPENAI_API_KEY`        | _(Optional)_ Enables LLM-authored executive briefs; falls back to built-in analytics engine when unset    |
| `OPENAI_MODEL`          | _(Optional)_ OpenAI model ID (defaults to `gpt-4o-mini`)                                                  |

```bash
# 3. Apply database migrations to Neon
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

## Production & Google Play Launch

See [LAUNCH_CHECKLIST.md](./LAUNCH_CHECKLIST.md) for Vercel environment configuration, Neon production pooling, and Google Play TWA (`assetlinks.json`, Data Safety, and account deletion) steps.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting changes. Use [SECURITY.md](SECURITY.md) to report security issues privately. Public source is provided for review. No open-source license has been granted.
