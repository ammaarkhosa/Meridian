import "server-only";

import { and, asc, eq, ne, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/db";
import { organizationMembers, organizations, userProfiles, type WorkspaceRole } from "@/db/schema";
import {
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
} from "@/lib/validations/workspace";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";

export type UserOrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  timezone: string;
  currency: string;
  logoUrl: string | null;
  role: WorkspaceRole;
  title: string | null;
  joinedAt: Date;
};

export type WorkspaceContext = {
  organization: typeof organizations.$inferSelect;
  membership: typeof organizationMembers.$inferSelect;
};

export type WorkspaceOverviewStats = {
  activeMembersCount: number;
  pendingInvitationsCount: number;
  activeProjectsCount: number;
  totalProjectsCount: number;
  atRiskProjectsCount: number;
  activeClientsCount: number;
  openTasksCount: number;
  completedTasksCount: number;
  overdueTasksCount: number;
  myOpenTasksCount: number;
  pendingApprovalsCount: number;
  totalMinutesLogged: number;
  billableMinutesLogged: number;
};

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string; cause?: { code?: string } }).code;
  const causeCode = (error as { cause?: { code?: string } }).cause?.code;
  return code === "23505" || causeCode === "23505";
}

/** Per-request cached list of active workspaces for a user. */
export const listUserOrganizations = cache(
  async (userId: string): Promise<UserOrganizationSummary[]> => {
    const rows = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        industry: organizations.industry,
        timezone: organizations.timezone,
        currency: organizations.currency,
        logoUrl: organizations.logoUrl,
        role: organizationMembers.role,
        title: organizationMembers.title,
        joinedAt: organizationMembers.joinedAt,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, "active")))
      .orderBy(asc(organizations.name))
      .limit(100);

    return rows;
  },
);

export async function getDefaultWorkspaceSlug(userId: string): Promise<string | null> {
  const [[profile], workspaces] = await Promise.all([
    db
      .select({ defaultOrganizationId: userProfiles.defaultOrganizationId })
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1),
    listUserOrganizations(userId),
  ]);

  if (workspaces.length === 0) {
    return null;
  }

  if (profile?.defaultOrganizationId) {
    const preferred = workspaces.find((w) => w.id === profile.defaultOrganizationId);
    if (preferred) return preferred.slug;
  }

  return workspaces[0].slug;
}

/** Per-request cached slug lookup + active membership check. */
export const getWorkspaceContextBySlug = cache(
  async (userId: string, slug: string): Promise<WorkspaceContext | null> => {
    const [row] = await db
      .select({
        organization: organizations,
        membership: organizationMembers,
      })
      .from(organizations)
      .innerJoin(
        organizationMembers,
        and(
          eq(organizationMembers.organizationId, organizations.id),
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .where(eq(organizations.slug, slug))
      .limit(1);

    return row ?? null;
  },
);

/**
 * Per-request cached organizationId membership check.
 * Deduplicates RBAC lookups across layout and all parallel services within one RSC render.
 */
export const requireWorkspaceContextById = cache(
  async (userId: string, organizationId: string): Promise<WorkspaceContext> => {
    const [row] = await db
      .select({
        organization: organizations,
        membership: organizationMembers,
      })
      .from(organizations)
      .innerJoin(
        organizationMembers,
        and(
          eq(organizationMembers.organizationId, organizations.id),
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .where(eq(organizations.id, organizationId))
      .limit(1);

    if (!row) {
      throw new AppError("FORBIDDEN", "You do not have access to this workspace.");
    }

    return row;
  },
);

export async function createOrganization(
  userId: string,
  input: CreateOrganizationInput,
): Promise<typeof organizations.$inferSelect> {
  const [existing] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.slug, input.slug))
    .limit(1);

  if (existing) {
    throw new AppError("CONFLICT", "That workspace URL is already taken. Try a different slug.");
  }

  try {
    return await db.transaction(async (tx) => {
      const orgId = createId("org");
      const [created] = await tx
        .insert(organizations)
        .values({
          id: orgId,
          name: input.name,
          slug: input.slug,
          industry: input.industry || null,
          timezone: input.timezone,
          currency: input.currency,
          createdById: userId,
        })
        .returning();

      await tx.insert(organizationMembers).values({
        id: createId("mem"),
        organizationId: orgId,
        userId,
        role: "owner",
        status: "active",
      });

      await tx
        .insert(userProfiles)
        .values({
          userId,
          timezone: input.timezone,
          defaultOrganizationId: orgId,
        })
        .onConflictDoUpdate({
          target: userProfiles.userId,
          set: { defaultOrganizationId: orgId },
        });

      await recordActivity(
        {
          organizationId: orgId,
          actorId: userId,
          entityType: "organization",
          entityId: orgId,
          action: "organization.created",
          summary: `Created workspace "${created.name}"`,
          metadata: { slug: created.slug, currency: created.currency, timezone: created.timezone },
        },
        tx,
      );

      return created;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("CONFLICT", "That workspace URL is already taken. Try a different slug.");
    }
    throw error;
  }
}

export async function updateOrganization(
  actorId: string,
  input: UpdateOrganizationInput,
): Promise<{ organization: typeof organizations.$inferSelect; slugChanged: boolean }> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(
    membership.role,
    "workspace:update",
    "Only workspace Owners and Admins can update organization settings.",
  );

  const slugChanged = organization.slug !== input.slug;
  if (slugChanged) {
    const [conflict] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(and(eq(organizations.slug, input.slug), ne(organizations.id, organization.id)))
      .limit(1);

    if (conflict) {
      throw new AppError("CONFLICT", "That workspace URL is already taken.");
    }
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(organizations)
        .set({
          name: input.name,
          slug: input.slug,
          industry: input.industry || null,
          timezone: input.timezone,
          currency: input.currency,
        })
        .where(eq(organizations.id, organization.id))
        .returning();

      await recordActivity(
        {
          organizationId: organization.id,
          actorId,
          entityType: "organization",
          entityId: organization.id,
          action: "organization.updated",
          summary: `Updated workspace settings for "${row.name}"`,
          metadata: {
            previousName: organization.name,
            name: row.name,
            slugChanged,
            currency: row.currency,
            timezone: row.timezone,
          },
        },
        tx,
      );

      return row;
    });

    return { organization: updated, slugChanged };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new AppError("CONFLICT", "That workspace URL is already taken.");
    }
    throw error;
  }
}

export async function setDefaultOrganization(
  userId: string,
  organizationId: string,
): Promise<void> {
  await requireWorkspaceContextById(userId, organizationId);
  await db
    .insert(userProfiles)
    .values({ userId, defaultOrganizationId: organizationId })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: { defaultOrganizationId: organizationId },
    });
}

/**
 * Fetches all workspace overview KPIs in a single PostgreSQL round-trip
 * instead of issuing 5+ parallel queries across the Neon WebSocket pool.
 */
export async function getWorkspaceOverviewStats(
  organizationId: string,
  userId: string,
): Promise<WorkspaceOverviewStats> {
  const { membership } = await requireWorkspaceContextById(userId, organizationId);
  assertPermission(membership.role, "report:view");
  const todayIso = new Date().toISOString().slice(0, 10);
  const res = await db.execute<{
    active_members: number;
    pending_invites: number;
    total_projects: number;
    active_projects: number;
    at_risk_projects: number;
    active_clients: number;
    open_tasks: number;
    completed_tasks: number;
    overdue_tasks: number;
    my_open_tasks: number;
    pending_approvals: number;
    total_minutes: number;
    billable_minutes: number;
  }>(sql`
    select
      (select count(*)::int from organization_members where organization_id = ${organizationId} and status = 'active') as active_members,
      (select count(*)::int from organization_invitations where organization_id = ${organizationId} and status = 'pending') as pending_invites,
      (select count(*)::int from projects where organization_id = ${organizationId}) as total_projects,
      (select count(*)::int from projects where organization_id = ${organizationId} and status = 'active') as active_projects,
      (select count(*)::int from projects where organization_id = ${organizationId} and status in ('planning', 'active') and health in ('at_risk', 'off_track')) as at_risk_projects,
      (select count(*)::int from clients where organization_id = ${organizationId} and status = 'active') as active_clients,
      (select count(*)::int from tasks where organization_id = ${organizationId} and parent_task_id is null and status not in ('done', 'canceled')) as open_tasks,
      (select count(*)::int from tasks where organization_id = ${organizationId} and parent_task_id is null and status = 'done') as completed_tasks,
      (select count(*)::int from tasks where organization_id = ${organizationId} and parent_task_id is null and status not in ('done', 'canceled') and due_date is not null and due_date < ${todayIso}) as overdue_tasks,
      (select count(*)::int from tasks where organization_id = ${organizationId} and parent_task_id is null and status not in ('done', 'canceled') and assignee_id = ${userId}) as my_open_tasks,
      (select count(*)::int from approvals where organization_id = ${organizationId} and status = 'pending') as pending_approvals,
      (select coalesce(sum(duration_minutes), 0)::int from time_entries where organization_id = ${organizationId} and status <> 'rejected') as total_minutes,
      (select coalesce(sum(duration_minutes) filter (where billable = true), 0)::int from time_entries where organization_id = ${organizationId} and status <> 'rejected') as billable_minutes
  `);

  const row = res.rows[0];
  return {
    activeMembersCount: Number(row?.active_members ?? 0),
    pendingInvitationsCount: Number(row?.pending_invites ?? 0),
    activeProjectsCount: Number(row?.active_projects ?? 0),
    totalProjectsCount: Number(row?.total_projects ?? 0),
    atRiskProjectsCount: Number(row?.at_risk_projects ?? 0),
    activeClientsCount: Number(row?.active_clients ?? 0),
    openTasksCount: Number(row?.open_tasks ?? 0),
    completedTasksCount: Number(row?.completed_tasks ?? 0),
    overdueTasksCount: Number(row?.overdue_tasks ?? 0),
    myOpenTasksCount: Number(row?.my_open_tasks ?? 0),
    pendingApprovalsCount: Number(row?.pending_approvals ?? 0),
    totalMinutesLogged: Number(row?.total_minutes ?? 0),
    billableMinutesLogged: Number(row?.billable_minutes ?? 0),
  };
}
