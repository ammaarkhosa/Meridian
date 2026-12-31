# MERIDIAN architecture

## Layers

```
Route (app/)  ──►  Server Action / Route Handler  ──►  Domain service (server/services)  ──►  db (Drizzle)
     ▲                         │
     └── Server Components ────┘   (read via services; mutate via actions)
```

| Layer           | Location                                                                | Responsibility                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Routes & UI     | `src/app`                                                               | Thin: compose components, read data through services, wrap request-time reads in `<Suspense>`.                                                                            |
| Components      | `src/components`                                                        | `ui/` = shadcn primitives (owned, editable). `motion/` = animation tokens & primitives. Feature components live with their feature.                                       |
| Features        | `src/features/<domain>`                                                 | Feature-scoped UI, Server Actions (`actions.ts`) and Zod schemas. Actions: authenticate → validate (Zod) → call service → revalidate/update tags → return `ActionResult`. |
| Domain services | `src/server/services`                                                   | All business rules and authorisation checks. Framework-agnostic (no React/Next imports). Accept a `Transaction` when composing.                                           |
| Data            | `src/db`                                                                | Drizzle client (`index.ts`) and schema modules (`schema/*`), re-exported from `schema/index.ts`.                                                                          |
| Auth            | `src/server/auth.ts`, `src/server/session.ts`, `src/lib/auth-client.ts` | Better Auth instance, server session DAL, browser client.                                                                                                                 |
| Shared          | `src/lib`                                                               | `env.ts` (validated env, server-only), `validations/`, `utils.ts`.                                                                                                        |

## Conventions

- **Server-only code** imports `server-only` so it can never be bundled for the browser.
- **Validation**: every external input (forms, route params, search params, webhooks) is parsed with Zod at the boundary.
- **Errors**: expected failures throw `AppError` from services; actions map them with `toActionError`. Unexpected errors bubble to `error.tsx`.
- **Authorisation** is enforced in services, never only in UI or `proxy.ts`.
- **Cache Components** is enabled: reading `headers()`/`cookies()` (e.g. sessions) must happen inside `<Suspense>`; cache stable reads with `'use cache'` + `cacheTag`, invalidate with `updateTag` in actions.
- **Database**: snake_case columns (`casing: "snake_case"`), `timestamptz` timestamps, text IDs. Generate migrations (`pnpm db:generate`) and commit `/drizzle`; use `db:push` only for throwaway prototyping.

## Database connections (Neon)

| Variable                | Endpoint                | Used by                                                                             |
| ----------------------- | ----------------------- | ----------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Pooled (`-pooler` host) | App runtime via `@neondatabase/serverless` Pool (WebSocket, supports transactions). |
| `DATABASE_URL_UNPOOLED` | Direct (no `-pooler`)   | Drizzle Kit (migrate/push/studio). Falls back to `DATABASE_URL` if unset.           |
