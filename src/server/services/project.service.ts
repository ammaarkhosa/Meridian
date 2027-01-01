import "server-only";

import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  clients,
  organizationMembers,
  type ProjectBillingModel,
  type ProjectHealth,
  type ProjectMemberRole,
  projectMembers,
  type ProjectPriority,
  projects,
  type ProjectStatus,
  user,
} from "@/db/schema";
import {
  type AddProjectMemberInput,
  type CreateProjectInput,
  PROJECT_MEMBER_ROLE_META,
  PROJECT_STATUS_META,
  type UpdateProjectInput,
  type UpdateProjectMemberInput,
} from "@/lib/validations/project";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

export type ProjectSummaryItem = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  priority: ProjectPriority;
  billingModel: ProjectBillingModel;
  budgetCents: number | null;
  hourlyRateCents: number | null;
  currency: string;
  startDate: string | null;
  targetDate: string | null;
  client: { id: string; name: string; code: string } | null;
  lead: { id: string; name: string; email: string } | null;
  memberCount: number;
  memberPreview: Array<{ userId: string; name: string }>;
  updatedAt: Date;
};

export type ProjectMemberItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  workspaceRole: string;
  role: ProjectMemberRole;
  allocationPercent: number | null;
  hourlyRateCents: number | null;
  addedAt: Date;
};

export type ProjectDetail = ProjectSummaryItem & {
  completedAt: Date | null;
  createdAt: Date;
  members: ProjectMemberItem[];
  canManageProject: boolean;
  canManageMembers: boolean;
};

function isUniqueError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string; cause?: { code?: string } }).code;
  const causeCode = (error as { cause?: { code?: string } }).cause?.code;
  return code === "23505" || causeCode === "23505";
}

export async function listProjects(
  actorId: string,
  organizationId: string,
  options?: { clientId?: string; status?: ProjectStatus },
): Promise<ProjectSummaryItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "project:view");
  const canViewBudget = hasPermission(membership.role, "budget:view");
  const canViewDirectory = hasPermission(membership.role, "member:view");

  const filters = [eq(projects.organizationId, organizationId)];
  if (options?.clientId) {
    filters.push(eq(projects.clientId, options.clientId));
  }
  if (options?.status) {
    filters.push(eq(projects.status, options.status));
  }

  // External Client users may ONLY see projects they are explicitly assigned to.
  if (membership.role === "client") {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    if (assigned.length === 0) {
      return [];
    }
    filters.push(
      inArray(
        projects.id,
        assigned.map((a) => a.projectId),
      ),
    );
  }

  const rows = await db
    .select({
      project: projects,
      clientId: clients.id,
      clientName: clients.name,
      clientCode: clients.code,
      leadId: user.id,
      leadName: user.name,
      leadEmail: user.email,
    })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .leftJoin(user, eq(projects.leadId, user.id))
    .where(and(...filters))
    .orderBy(desc(projects.updatedAt))
    .limit(200);

  if (rows.length === 0) {
    return [];
  }

  const projectIds = rows.map((r) => r.project.id);
  const memberRows = await db
    .select({
      projectId: projectMembers.projectId,
      userId: projectMembers.userId,
      name: user.name,
    })
    .from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .where(inArray(projectMembers.projectId, projectIds))
    .orderBy(asc(projectMembers.addedAt))
    .limit(1000);

  const membersByProject = new Map<string, Array<{ userId: string; name: string }>>();
  for (const m of memberRows) {
    const list = membersByProject.get(m.projectId) ?? [];
    list.push({ userId: m.userId, name: m.name });
    membersByProject.set(m.projectId, list);
  }

  return rows.map((r) => {
    const members = membersByProject.get(r.project.id) ?? [];
    return {
      id: r.project.id,
      key: r.project.key,
      name: r.project.name,
      description: r.project.description,
      status: r.project.status,
      health: r.project.health,
      priority: r.project.priority,
      billingModel: r.project.billingModel,
      budgetCents: canViewBudget ? r.project.budgetCents : null,
      hourlyRateCents: canViewBudget ? r.project.hourlyRateCents : null,
      currency: r.project.currency,
      startDate: r.project.startDate,
      targetDate: r.project.targetDate,
      client:
        r.clientId && r.clientName && r.clientCode
          ? { id: r.clientId, name: r.clientName, code: r.clientCode }
          : null,
      lead:
        r.leadId && r.leadName
          ? { id: r.leadId, name: r.leadName, email: canViewDirectory ? (r.leadEmail ?? "") : "" }
          : null,
      memberCount: members.length,
      memberPreview: members.slice(0, 4),
      updatedAt: r.project.updatedAt,
    };
  });
}

export async function getProjectDetail(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<ProjectDetail | null> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "project:view");
  const canViewBudget = hasPermission(membership.role, "budget:view");
  const canViewDirectory = hasPermission(membership.role, "member:view");

  const [row] = await db
    .select({
      project: projects,
      clientId: clients.id,
      clientName: clients.name,
      clientCode: clients.code,
      leadId: user.id,
      leadName: user.name,
      leadEmail: user.email,
    })
    .from(projects)
    .leftJoin(clients, eq(projects.clientId, clients.id))
    .leftJoin(user, eq(projects.leadId, user.id))
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
    .limit(1);

  if (!row) return null;

  const memberRows = await db
    .select({
      id: projectMembers.id,
      userId: projectMembers.userId,
      name: user.name,
      email: user.email,
      workspaceRole: organizationMembers.role,
      role: projectMembers.role,
      allocationPercent: projectMembers.allocationPercent,
      hourlyRateCents: projectMembers.hourlyRateCents,
      addedAt: projectMembers.addedAt,
    })
    .from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .innerJoin(
      organizationMembers,
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.userId, projectMembers.userId),
      ),
    )
    .where(
      and(
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.organizationId, organizationId),
      ),
    )
    .orderBy(asc(projectMembers.addedAt))
    .limit(500);

  const actorProjectMembership = memberRows.find((m) => m.userId === actorId);

  // External client users cannot access projects they are not assigned to.
  if (membership.role === "client" && !actorProjectMembership) {
    return null;
  }

  const canManageProject = hasPermission(membership.role, "project:manage");
  const isProjectLead = actorProjectMembership?.role === "lead" || row.project.leadId === actorId;
  const canManageMembers = canManageProject || (canViewDirectory && isProjectLead);

  return {
    id: row.project.id,
    key: row.project.key,
    name: row.project.name,
    description: row.project.description,
    status: row.project.status,
    health: row.project.health,
    priority: row.project.priority,
    billingModel: row.project.billingModel,
    budgetCents: canViewBudget ? row.project.budgetCents : null,
    hourlyRateCents: canViewBudget ? row.project.hourlyRateCents : null,
    currency: row.project.currency,
    startDate: row.project.startDate,
    targetDate: row.project.targetDate,
    completedAt: row.project.completedAt,
    createdAt: row.project.createdAt,
    updatedAt: row.project.updatedAt,
    client:
      row.clientId && row.clientName && row.clientCode
        ? { id: row.clientId, name: row.clientName, code: row.clientCode }
        : null,
    lead:
      row.leadId && row.leadName
        ? {
            id: row.leadId,
            name: row.leadName,
            email: canViewDirectory ? (row.leadEmail ?? "") : "",
          }
        : null,
    memberCount: memberRows.length,
    memberPreview: memberRows.slice(0, 4).map((m) => ({ userId: m.userId, name: m.name })),
    members: memberRows.map((member) => ({
      ...member,
      email: canViewDirectory ? member.email : "",
      hourlyRateCents: canViewBudget ? member.hourlyRateCents : null,
    })),
    canManageProject,
    canManageMembers,
  };
}

export async function createProject(
  actorId: string,
  input: CreateProjectInput,
): Promise<typeof projects.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "project:create",
    "Only Owners, Admins, and Managers can create projects.",
  );

  // Verify key uniqueness within organization
  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.organizationId, input.organizationId), eq(projects.key, input.key)))
    .limit(1);

  if (existing) {
    throw new AppError("CONFLICT", `Project key "${input.key}" is already in use.`);
  }

  // Verify optional client belongs to same organization
  const clientId = input.clientId || null;
  if (clientId) {
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.organizationId, input.organizationId)))
      .limit(1);
    if (!client) {
      throw new AppError("NOT_FOUND", "Selected client does not belong to this workspace.");
    }
  }

  // Verify optional lead is an active workspace member
  const leadId = input.leadId || actorId;
  const [leadMember] = await db
    .select({ userId: organizationMembers.userId })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.organizationId, input.organizationId),
        eq(organizationMembers.userId, leadId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .limit(1);

  if (!leadMember) {
    throw new AppError("NOT_FOUND", "Selected project lead is not an active workspace member.");
  }

  try {
    return await db.transaction(async (tx) => {
      const projectId = createId("prj");
      const [created] = await tx
        .insert(projects)
        .values({
          id: projectId,
          organizationId: input.organizationId,
          clientId,
          name: input.name,
          key: input.key,
          description: input.description || null,
          status: input.status,
          health: input.health,
          priority: input.priority,
          billingModel: input.billingModel,
          budgetCents: input.budgetCents ?? null,
          hourlyRateCents: input.hourlyRateCents ?? null,
          currency: input.currency,
          startDate: input.startDate || null,
          targetDate: input.targetDate || null,
          completedAt: input.status === "completed" ? new Date() : null,
          leadId,
          createdById: actorId,
        })
        .returning();

      // Always enroll the project lead in project_members
      await tx.insert(projectMembers).values({
        id: createId("pmm"),
        organizationId: input.organizationId,
        projectId,
        userId: leadId,
        role: "lead",
      });

      // If creator is different from lead, also enroll creator as contributor
      if (actorId !== leadId) {
        await tx.insert(projectMembers).values({
          id: createId("pmm"),
          organizationId: input.organizationId,
          projectId,
          userId: actorId,
          role: "contributor",
        });
      }

      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "project",
          entityId: projectId,
          action: "project.created",
          summary: `Created project "${created.name}" (${created.key})`,
          metadata: { key: created.key, status: created.status, clientId: created.clientId },
        },
        tx,
      );

      return created;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new AppError("CONFLICT", `Project key "${input.key}" is already in use.`);
    }
    throw error;
  }
}

export async function updateProject(
  actorId: string,
  input: UpdateProjectInput,
): Promise<typeof projects.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "project:manage",
    "Only Owners, Admins, and Managers can update project settings.",
  );

  const [current] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  if (current.key !== input.key) {
    const [conflict] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          eq(projects.organizationId, input.organizationId),
          eq(projects.key, input.key),
          ne(projects.id, current.id),
        ),
      )
      .limit(1);
    if (conflict) {
      throw new AppError("CONFLICT", `Project key "${input.key}" is already in use.`);
    }
  }

  const clientId = input.clientId || null;
  if (clientId) {
    const [client] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(and(eq(clients.id, clientId), eq(clients.organizationId, input.organizationId)))
      .limit(1);
    if (!client) {
      throw new AppError("NOT_FOUND", "Selected client does not belong to this workspace.");
    }
  }

  const leadId = input.leadId || null;
  if (leadId) {
    const [leadMember] = await db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, input.organizationId),
          eq(organizationMembers.userId, leadId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .limit(1);
    if (!leadMember) {
      throw new AppError("NOT_FOUND", "Selected project lead is not an active workspace member.");
    }
  }

  const statusChanged = current.status !== input.status;
  const completedAt =
    input.status === "completed"
      ? (current.completedAt ?? new Date())
      : statusChanged
        ? null
        : current.completedAt;

  try {
    return await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(projects)
        .set({
          clientId,
          name: input.name,
          key: input.key,
          description: input.description || null,
          status: input.status,
          health: input.health,
          priority: input.priority,
          billingModel: input.billingModel,
          budgetCents: input.budgetCents ?? null,
          hourlyRateCents: input.hourlyRateCents ?? null,
          currency: input.currency,
          startDate: input.startDate || null,
          targetDate: input.targetDate || null,
          completedAt,
          leadId,
        })
        .where(and(eq(projects.id, current.id), eq(projects.organizationId, input.organizationId)))
        .returning();

      // Ensure a newly designated lead is also listed in project_members
      if (leadId && leadId !== current.leadId) {
        await tx
          .insert(projectMembers)
          .values({
            id: createId("pmm"),
            organizationId: input.organizationId,
            projectId: current.id,
            userId: leadId,
            role: "lead",
          })
          .onConflictDoUpdate({
            target: [projectMembers.projectId, projectMembers.userId],
            set: { role: "lead" },
          });
      }

      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "project",
          entityId: updated.id,
          action: statusChanged ? "project.status_changed" : "project.updated",
          summary: statusChanged
            ? `Moved project "${updated.name}" to ${PROJECT_STATUS_META[updated.status].label}`
            : `Updated project "${updated.name}" (${updated.key})`,
          metadata: {
            key: updated.key,
            previousStatus: current.status,
            status: updated.status,
            health: updated.health,
          },
        },
        tx,
      );

      return updated;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new AppError("CONFLICT", `Project key "${input.key}" is already in use.`);
    }
    throw error;
  }
}

async function assertCanManageProjectMembers(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<{ project: typeof projects.$inferSelect; canViewBudget: boolean }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  assertPermission(membership.role, "member:view");
  const canViewBudget = hasPermission(membership.role, "budget:view");
  if (hasPermission(membership.role, "project:manage")) {
    return { project, canViewBudget };
  }

  const [actorProjMember] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actorId)))
    .limit(1);

  if (actorProjMember?.role === "lead" || project.leadId === actorId) {
    return { project, canViewBudget };
  }

  throw new AppError(
    "FORBIDDEN",
    "Only Owners, Admins, Managers, or the Project Lead can manage project members.",
  );
}

export async function addProjectMember(
  actorId: string,
  input: AddProjectMemberInput,
): Promise<typeof projectMembers.$inferSelect> {
  const { project, canViewBudget } = await assertCanManageProjectMembers(
    actorId,
    input.organizationId,
    input.projectId,
  );
  if (!canViewBudget && input.hourlyRateCents != null) {
    throw new AppError("FORBIDDEN", "You cannot set a billing rate for this project.");
  }

  // Target must be an active member of the same organization
  const [orgMember] = await db
    .select({ userId: organizationMembers.userId, userName: user.name })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.organizationId, input.organizationId),
        eq(organizationMembers.userId, input.userId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .limit(1);

  if (!orgMember) {
    throw new AppError("NOT_FOUND", "User is not an active member of this workspace.");
  }

  const [already] = await db
    .select({ id: projectMembers.id })
    .from(projectMembers)
    .where(
      and(eq(projectMembers.projectId, input.projectId), eq(projectMembers.userId, input.userId)),
    )
    .limit(1);

  if (already) {
    throw new AppError("CONFLICT", `${orgMember.userName} is already assigned to this project.`);
  }

  return db.transaction(async (tx) => {
    const memberId = createId("pmm");
    const [created] = await tx
      .insert(projectMembers)
      .values({
        id: memberId,
        organizationId: input.organizationId,
        projectId: input.projectId,
        userId: input.userId,
        role: input.role,
        allocationPercent: input.allocationPercent ?? null,
        hourlyRateCents: input.hourlyRateCents ?? null,
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "project",
        entityId: project.id,
        action: "project_member.added",
        summary: `Assigned ${orgMember.userName} to "${project.name}" as ${PROJECT_MEMBER_ROLE_META[input.role].label}`,
        metadata: {
          projectId: project.id,
          projectKey: project.key,
          memberUserId: input.userId,
          role: input.role,
        },
      },
      tx,
    );

    return created;
  });
}

export async function updateProjectMember(
  actorId: string,
  input: UpdateProjectMemberInput,
): Promise<typeof projectMembers.$inferSelect> {
  const { project, canViewBudget } = await assertCanManageProjectMembers(
    actorId,
    input.organizationId,
    input.projectId,
  );
  if (!canViewBudget && input.hourlyRateCents != null) {
    throw new AppError("FORBIDDEN", "You cannot change a billing rate for this project.");
  }

  const [target] = await db
    .select({ member: projectMembers, userName: user.name })
    .from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .where(
      and(
        eq(projectMembers.id, input.projectMemberId),
        eq(projectMembers.projectId, input.projectId),
        eq(projectMembers.organizationId, input.organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new AppError("NOT_FOUND", "Project member not found.");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(projectMembers)
      .set({
        role: input.role,
        allocationPercent: input.allocationPercent ?? null,
        // A lead without budget access receives a redacted null. Leave the stored rate untouched.
        ...(canViewBudget ? { hourlyRateCents: input.hourlyRateCents ?? null } : {}),
      })
      .where(
        and(
          eq(projectMembers.id, target.member.id),
          eq(projectMembers.organizationId, input.organizationId),
        ),
      )
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "project",
        entityId: project.id,
        action: "project_member.updated",
        summary: `Updated ${target.userName}'s assignment on "${project.name}" (${PROJECT_MEMBER_ROLE_META[input.role].label})`,
        metadata: {
          projectId: project.id,
          memberUserId: target.member.userId,
          role: input.role,
          allocationPercent: input.allocationPercent ?? null,
        },
      },
      tx,
    );

    return updated;
  });
}

export async function removeProjectMember(
  actorId: string,
  organizationId: string,
  projectId: string,
  projectMemberId: string,
): Promise<void> {
  const { project } = await assertCanManageProjectMembers(actorId, organizationId, projectId);

  const [target] = await db
    .select({ member: projectMembers, userName: user.name })
    .from(projectMembers)
    .innerJoin(user, eq(projectMembers.userId, user.id))
    .where(
      and(
        eq(projectMembers.id, projectMemberId),
        eq(projectMembers.projectId, projectId),
        eq(projectMembers.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new AppError("NOT_FOUND", "Project member not found.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(projectMembers)
      .where(
        and(
          eq(projectMembers.id, target.member.id),
          eq(projectMembers.organizationId, organizationId),
        ),
      );

    if (project.leadId === target.member.userId) {
      await tx
        .update(projects)
        .set({ leadId: null })
        .where(and(eq(projects.id, project.id), eq(projects.organizationId, organizationId)));
    }

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "project",
        entityId: project.id,
        action: "project_member.removed",
        summary: `Removed ${target.userName} from "${project.name}"`,
        metadata: { projectId: project.id, memberUserId: target.member.userId },
      },
      tx,
    );
  });
}
