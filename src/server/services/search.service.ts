import "server-only";

import { and, desc, eq, inArray, or, sql } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import { approvals, clients, documents, projectMembers, projects, tasks } from "@/db/schema";
import { hasPermission } from "@/server/lib/permissions";
import { requireWorkspaceContextById } from "@/server/services/organization.service";

export type SearchEntityType = "project" | "task" | "client" | "document" | "approval";

export type SearchResultItem = {
  id: string;
  type: SearchEntityType;
  title: string;
  subtitle: string;
  badge: string;
  status: string;
  href: string;
  updatedAt: string;
  meta: Array<{ label: string; value: string }>;
};

export type GlobalSearchResponse = {
  query: string;
  totalCount: number;
  groups: {
    projects: SearchResultItem[];
    tasks: SearchResultItem[];
    clients: SearchResultItem[];
    documents: SearchResultItem[];
    approvals: SearchResultItem[];
  };
};

const GROUP_LIMIT = 6;

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function formatStatusLabel(raw: string): string {
  return raw.replace(/_/g, " ");
}

/**
 * Full-stack hybrid PostgreSQL search combining `to_tsvector` full-text search
 * with `pg_trgm` fuzzy trigram similarity and escaped ILIKE prefix matching.
 *
 * Security:
 * - Strictly scoped to the authenticated user's verified `organizationId`.
 * - Enforces external `client` role isolation (assigned projects only,
 *   `client_shared` documents only, zero CRM client directory access).
 */
export async function searchWorkspaceRecords(
  userId: string,
  organizationId: string,
  rawQuery: string,
): Promise<GlobalSearchResponse> {
  const { organization, membership } = await requireWorkspaceContextById(userId, organizationId);
  const query = rawQuery.trim();
  const slug = organization.slug;

  if (query.length < 2) {
    return {
      query,
      totalCount: 0,
      groups: { projects: [], tasks: [], clients: [], documents: [], approvals: [] },
    };
  }

  const isExternalClient = membership.role === "client";
  const canViewClients = hasPermission(membership.role, "client:view");
  const likePattern = `%${escapeLikePattern(query)}%`;

  // For external clients, resolve the explicit allow-list of assigned project IDs first.
  let allowedProjectIds: string[] | null = null;
  if (isExternalClient) {
    const memberProjects = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, userId)),
      )
      .limit(200);
    allowedProjectIds = memberProjects.map((row) => row.projectId);
  }

  const projectRank = sql<number>`GREATEST(
    ts_rank(
      to_tsvector('english', coalesce(${projects.name}, '') || ' ' || coalesce(${projects.key}, '') || ' ' || coalesce(${projects.description}, '')),
      plainto_tsquery('english', ${query})
    ),
    word_similarity(${query}, ${projects.name}),
    similarity(${projects.key}, ${query})
  )`;

  const projectPromise =
    allowedProjectIds !== null && allowedProjectIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            id: projects.id,
            name: projects.name,
            key: projects.key,
            description: projects.description,
            status: projects.status,
            health: projects.health,
            priority: projects.priority,
            targetDate: projects.targetDate,
            updatedAt: projects.updatedAt,
            clientName: clients.name,
          })
          .from(projects)
          .leftJoin(clients, eq(projects.clientId, clients.id))
          .where(
            and(
              eq(projects.organizationId, organizationId),
              allowedProjectIds !== null ? inArray(projects.id, allowedProjectIds) : undefined,
              or(
                sql`to_tsvector('english', coalesce(${projects.name}, '') || ' ' || coalesce(${projects.key}, '') || ' ' || coalesce(${projects.description}, '')) @@ plainto_tsquery('english', ${query})`,
                sql`${query} <% ${projects.name}`,
                sql`${projects.name} % ${query}`,
                sql`${projects.key} % ${query}`,
                sql`${projects.name} ILIKE ${likePattern} ESCAPE '\\'`,
                sql`${projects.key} ILIKE ${likePattern} ESCAPE '\\'`,
              ),
            ),
          )
          .orderBy(desc(projectRank), desc(projects.updatedAt))
          .limit(GROUP_LIMIT);

  const taskRank = sql<number>`GREATEST(
    ts_rank(
      to_tsvector('english', coalesce(${tasks.title}, '') || ' ' || coalesce(${tasks.description}, '')),
      plainto_tsquery('english', ${query})
    ),
    word_similarity(${query}, ${tasks.title})
  )`;

  const taskPromise =
    allowedProjectIds !== null && allowedProjectIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            id: tasks.id,
            projectId: tasks.projectId,
            number: tasks.number,
            title: tasks.title,
            status: tasks.status,
            priority: tasks.priority,
            dueDate: tasks.dueDate,
            updatedAt: tasks.updatedAt,
            projectKey: projects.key,
            projectName: projects.name,
          })
          .from(tasks)
          .innerJoin(projects, eq(tasks.projectId, projects.id))
          .where(
            and(
              eq(tasks.organizationId, organizationId),
              allowedProjectIds !== null ? inArray(tasks.projectId, allowedProjectIds) : undefined,
              or(
                sql`to_tsvector('english', coalesce(${tasks.title}, '') || ' ' || coalesce(${tasks.description}, '')) @@ plainto_tsquery('english', ${query})`,
                sql`${query} <% ${tasks.title}`,
                sql`${tasks.title} % ${query}`,
                sql`${tasks.title} ILIKE ${likePattern} ESCAPE '\\'`,
                sql`(${projects.key} || '-' || ${tasks.number}::text) ILIKE ${likePattern} ESCAPE '\\'`,
              ),
            ),
          )
          .orderBy(desc(taskRank), desc(tasks.updatedAt))
          .limit(GROUP_LIMIT);

  const clientRank = sql<number>`GREATEST(
    ts_rank(
      to_tsvector('english', coalesce(${clients.name}, '') || ' ' || coalesce(${clients.code}, '') || ' ' || coalesce(${clients.primaryContactName}, '') || ' ' || coalesce(${clients.industry}, '')),
      plainto_tsquery('english', ${query})
    ),
    word_similarity(${query}, ${clients.name}),
    similarity(${clients.code}, ${query})
  )`;

  const clientPromise = !canViewClients
    ? Promise.resolve([])
    : db
        .select({
          id: clients.id,
          name: clients.name,
          code: clients.code,
          industry: clients.industry,
          status: clients.status,
          pipelineStage: clients.pipelineStage,
          primaryContactName: clients.primaryContactName,
          updatedAt: clients.updatedAt,
        })
        .from(clients)
        .where(
          and(
            eq(clients.organizationId, organizationId),
            or(
              sql`to_tsvector('english', coalesce(${clients.name}, '') || ' ' || coalesce(${clients.code}, '') || ' ' || coalesce(${clients.primaryContactName}, '') || ' ' || coalesce(${clients.industry}, '')) @@ plainto_tsquery('english', ${query})`,
              sql`${query} <% ${clients.name}`,
              sql`${clients.name} % ${query}`,
              sql`${clients.code} % ${query}`,
              sql`${clients.name} ILIKE ${likePattern} ESCAPE '\\'`,
              sql`${clients.code} ILIKE ${likePattern} ESCAPE '\\'`,
              sql`coalesce(${clients.primaryContactName}, '') ILIKE ${likePattern} ESCAPE '\\'`,
            ),
          ),
        )
        .orderBy(desc(clientRank), desc(clients.updatedAt))
        .limit(GROUP_LIMIT);

  const docRank = sql<number>`GREATEST(
    ts_rank(
      to_tsvector('english', coalesce(${documents.title}, '') || ' ' || coalesce(${documents.category}, '')),
      plainto_tsquery('english', ${query})
    ),
    word_similarity(${query}, ${documents.title})
  )`;

  const documentPromise =
    allowedProjectIds !== null && allowedProjectIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            id: documents.id,
            title: documents.title,
            category: documents.category,
            status: documents.status,
            visibility: documents.visibility,
            currentVersionNumber: documents.currentVersionNumber,
            updatedAt: documents.updatedAt,
            projectKey: projects.key,
          })
          .from(documents)
          .leftJoin(projects, eq(documents.projectId, projects.id))
          .where(
            and(
              eq(documents.organizationId, organizationId),
              isExternalClient ? eq(documents.visibility, "client_shared") : undefined,
              allowedProjectIds !== null
                ? inArray(documents.projectId, allowedProjectIds)
                : undefined,
              or(
                sql`to_tsvector('english', coalesce(${documents.title}, '') || ' ' || coalesce(${documents.category}, '')) @@ plainto_tsquery('english', ${query})`,
                sql`${query} <% ${documents.title}`,
                sql`${documents.title} % ${query}`,
                sql`${documents.title} ILIKE ${likePattern} ESCAPE '\\'`,
                sql`${documents.category} ILIKE ${likePattern} ESCAPE '\\'`,
              ),
            ),
          )
          .orderBy(desc(docRank), desc(documents.updatedAt))
          .limit(GROUP_LIMIT);

  const approvalRank = sql<number>`GREATEST(
    ts_rank(
      to_tsvector('english', coalesce(${approvals.title}, '') || ' ' || coalesce(${approvals.description}, '')),
      plainto_tsquery('english', ${query})
    ),
    word_similarity(${query}, ${approvals.title})
  )`;

  const approvalPromise =
    allowedProjectIds !== null && allowedProjectIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            id: approvals.id,
            title: approvals.title,
            entityType: approvals.entityType,
            status: approvals.status,
            dueDate: approvals.dueDate,
            updatedAt: approvals.updatedAt,
            projectKey: projects.key,
            projectName: projects.name,
          })
          .from(approvals)
          .innerJoin(projects, eq(approvals.projectId, projects.id))
          .where(
            and(
              eq(approvals.organizationId, organizationId),
              allowedProjectIds !== null
                ? or(
                    inArray(approvals.projectId, allowedProjectIds),
                    eq(approvals.approverId, userId),
                  )
                : undefined,
              or(
                sql`to_tsvector('english', coalesce(${approvals.title}, '') || ' ' || coalesce(${approvals.description}, '')) @@ plainto_tsquery('english', ${query})`,
                sql`${query} <% ${approvals.title}`,
                sql`${approvals.title} % ${query}`,
                sql`${approvals.title} ILIKE ${likePattern} ESCAPE '\\'`,
              ),
            ),
          )
          .orderBy(desc(approvalRank), desc(approvals.updatedAt))
          .limit(GROUP_LIMIT);

  const [projectRows, taskRows, clientRows, documentRows, approvalRows] = await Promise.all([
    projectPromise,
    taskPromise,
    clientPromise,
    documentPromise,
    approvalPromise,
  ]);

  const projectItems: SearchResultItem[] = projectRows.map((row) => ({
    id: row.id,
    type: "project",
    title: row.name,
    subtitle: row.clientName ? `${row.clientName} · ${row.key}` : `Internal · ${row.key}`,
    badge: row.key,
    status: formatStatusLabel(row.status),
    href: routes.workspaceProject(slug, row.id),
    updatedAt: row.updatedAt.toISOString(),
    meta: [
      { label: "Status", value: formatStatusLabel(row.status) },
      { label: "Health", value: formatStatusLabel(row.health) },
      { label: "Priority", value: formatStatusLabel(row.priority) },
      { label: "Target", value: row.targetDate ?? "Unscheduled" },
    ],
  }));

  const taskItems: SearchResultItem[] = taskRows.map((row) => {
    const taskCode = `${row.projectKey}-${row.number}`;
    return {
      id: row.id,
      type: "task",
      title: row.title,
      subtitle: `${taskCode} · ${row.projectName}`,
      badge: taskCode,
      status: formatStatusLabel(row.status),
      href: `${routes.workspaceProject(slug, row.projectId)}?task=${encodeURIComponent(row.id)}`,
      updatedAt: row.updatedAt.toISOString(),
      meta: [
        { label: "Project", value: row.projectName },
        { label: "Status", value: formatStatusLabel(row.status) },
        { label: "Priority", value: formatStatusLabel(row.priority) },
        { label: "Due", value: row.dueDate ?? "No due date" },
      ],
    };
  });

  const clientItems: SearchResultItem[] = clientRows.map((row) => ({
    id: row.id,
    type: "client",
    title: row.name,
    subtitle: [row.code, row.industry, row.primaryContactName].filter(Boolean).join(" · "),
    badge: row.code,
    status: formatStatusLabel(row.pipelineStage),
    href: routes.workspaceClient(slug, row.id),
    updatedAt: row.updatedAt.toISOString(),
    meta: [
      { label: "Code", value: row.code },
      { label: "Stage", value: formatStatusLabel(row.pipelineStage) },
      { label: "Account", value: formatStatusLabel(row.status) },
      { label: "Contact", value: row.primaryContactName ?? "Unassigned" },
    ],
  }));

  const documentItems: SearchResultItem[] = documentRows.map((row) => ({
    id: row.id,
    type: "document",
    title: row.title,
    subtitle: `${row.category} · v${row.currentVersionNumber}${row.projectKey ? ` · ${row.projectKey}` : ""}`,
    badge: `v${row.currentVersionNumber}`,
    status: formatStatusLabel(row.status),
    href: routes.workspaceDocument(slug, row.id),
    updatedAt: row.updatedAt.toISOString(),
    meta: [
      { label: "Category", value: row.category },
      { label: "Version", value: `v${row.currentVersionNumber}` },
      {
        label: "Visibility",
        value: row.visibility === "client_shared" ? "Client-shared" : "Internal",
      },
      { label: "Status", value: formatStatusLabel(row.status) },
    ],
  }));

  const approvalItems: SearchResultItem[] = approvalRows.map((row) => ({
    id: row.id,
    type: "approval",
    title: row.title,
    subtitle: `${row.projectKey} · ${formatStatusLabel(row.entityType)}`,
    badge: row.projectKey,
    status: formatStatusLabel(row.status),
    href: routes.workspaceApprovals(slug),
    updatedAt: row.updatedAt.toISOString(),
    meta: [
      { label: "Project", value: row.projectName },
      { label: "Type", value: formatStatusLabel(row.entityType) },
      { label: "Decision", value: formatStatusLabel(row.status) },
      { label: "Due", value: row.dueDate ?? "No deadline" },
    ],
  }));

  const totalCount =
    projectItems.length +
    taskItems.length +
    clientItems.length +
    documentItems.length +
    approvalItems.length;

  return {
    query,
    totalCount,
    groups: {
      projects: projectItems,
      tasks: taskItems,
      clients: clientItems,
      documents: documentItems,
      approvals: approvalItems,
    },
  };
}
