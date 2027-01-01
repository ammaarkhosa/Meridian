# Meridian application map

The Next.js App Router exposes 26 page patterns and five HTTP route handlers. The dynamic workspace segment is a slug. Server-side access uses the authenticated user and an active membership to resolve an organization ID. Record IDs are scoped to the organization. See [session.ts](../src/server/session.ts) and [permissions.ts](../src/server/lib/permissions.ts).

## Routes outside the workspace

| Route                       | Purpose                                                                   |
| --------------------------- | ------------------------------------------------------------------------- |
| `/`                         | Public tour. Signed-in users go to their default workspace or onboarding. |
| `/sign-up`, `/sign-in`      | Better Auth account registration and session creation                     |
| `/onboarding`               | Create a workspace and its owner membership                               |
| `/invite/[token]`           | Verify the invitation and join with the invited identity                  |
| `/privacy-policy`, `/terms` | Public policy, account deletion instructions and terms                    |

## Workspace pages

Append the following suffixes to `/w/[slug]`. The workspace layout loads the switcher, permission-aware navigation, inbox and command palette.

| Suffix                                  | Workflow                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Root                                    | Overview metrics, recent activity and project schedule. External clients go to the portal. |
| `/projects`, `/projects/[projectId]`    | Portfolio, dates, staffing, tasks, milestones and permitted financial summaries            |
| `/tasks`                                | Cross-project tasks, status changes, comments, subtasks and dependencies                   |
| `/clients`, `/clients/[clientId]`       | CRM pipeline, contact details and associated projects                                      |
| `/time`, `/budgets`                     | Time entry, billable hours, expenses, reviews and project burn                             |
| `/documents`, `/documents/[documentId]` | Library, sharing, version history and restore as a new version                             |
| `/approvals`, `/inbox`                  | Review requests, decisions and notifications for the signed-in user                        |
| `/reports`, `/automations`              | Trends, exports, insights, event rules and execution history                               |
| `/portal`                               | Client-visible work, shared documents and upcoming milestones                              |
| `/team`, `/activity`                    | Invitations, roles, membership status and workspace events                                 |
| `/settings`, `/settings/profile`        | Workspace configuration, personal profile and account deletion                             |

## HTTP interfaces

| Method and route                   | Behavior                                                                                                                                                                                                                            |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET and POST `/api/auth/[...all]`  | Better Auth session and identity operations                                                                                                                                                                                         |
| GET `/api/health`                  | Database connectivity and auth table status. Returns 503 on database failure.                                                                                                                                                       |
| GET `/api/search`                  | Single `workspaceId` and `q` of 2–100 characters. Filters by role and assignment. Returns up to six records per group.                                                                                                              |
| GET `/api/w/[slug]/reports/export` | Report permission and a single `type` of `projects` (default), `tasks` or `time`. Returns CSV.                                                                                                                                      |
| POST `/api/account/delete`         | Authenticated JSON request with current password and literal `DELETE` confirmation. The last active owner of a shared workspace must transfer ownership. Workspaces where the deleting owner is the only active member are deleted. |

The manifest, Open Graph image, sitemap, robots file and Digital Asset Links are separate metadata resources. Replace the placeholder Android package and signing fingerprint before launch.

## Storage and business rules

[Drizzle schemas](../src/db/schema) define 25 tables and 27 enums. [Migrations](../drizzle) apply in order.

| Migration | Tables or changes                                                                                     | Responsibility                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 0000      | `users`, `sessions`, `accounts`, `verifications`                                                      | Identity, credentials and session expiry                                                 |
| 0001      | `organizations`, `organization_members`, `organization_invitations`, `user_profiles`, `activity_logs` | Tenant, role, invitation lifecycle, profile and activity                                 |
| 0002      | `clients`, `projects`, `project_members`                                                              | CRM ownership, project assignments, rates and allocation                                 |
| 0003      | `tasks`, `task_dependencies`, `milestones`                                                            | Per-project numbering, one subtask level, dependency cycle checks and milestone progress |
| 0004      | `time_entries`, `expenses`                                                                            | Duration and rate snapshots, spending and approvals                                      |
| 0005      | `documents`, `document_versions`, `approvals`, `notifications`                                        | Shared visibility, immutable revisions, sign-off and delivery                            |
| 0006      | `automation_rules`, `automation_runs`, `ai_insights`                                                  | Triggers, execution results and saved summaries                                          |
| 0007      | `task_comments` and CRM stages                                                                        | Discussion and pipeline tracking                                                         |
| 0008      | English full-text and trigram GIN indexes                                                             | PostgreSQL text and trigram matching                                                     |

The nine [feature action modules](../src/features) expose 50 Server Actions. Actions validate inputs and apply per-user rate checks. Selected actions also reject duplicate submissions within two seconds. The 21 [domain service modules](../src/server/services) handle persistence and authorization. The five workspace roles are owner, admin, manager, member and client. Project roles are a separate dimension. External clients see assigned projects and shared records. Financial and directory fields use separate permissions.

## Operational limits

- Rate limits and duplicate detection are process-local. Use shared counters and durable idempotency keys before relying on them across replicas.
- The command palette limits request duration, discards stale replies and validates returned links. Retry a failed search from the palette.
- Browser timer state is scoped to both user and workspace. Old unscoped drafts cannot be attributed safely and are ignored. Previously submitted time stays in PostgreSQL.
- Offline status is advisory. The app does not queue writes for background replay.
- Use the [launch checklist](../LAUNCH_CHECKLIST.md) for deployment and device testing.

## Suggested GitHub metadata

**About** — Project schedules, client work, budgets and approvals for service teams. Built with Next.js, TypeScript and PostgreSQL.

**Topics** — `nextjs`, `react`, `typescript`, `postgresql`, `drizzle-orm`, `project-management`, `time-tracking`, `crm`, `tailwindcss`
