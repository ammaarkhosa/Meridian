import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { milestones, type MilestoneStatus, projectMembers, projects, tasks } from "@/db/schema";
import {
  type CreateMilestoneInput,
  MILESTONE_STATUS_META,
  type UpdateMilestoneInput,
} from "@/lib/validations/task";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

export type ProjectMilestoneItem = {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  status: MilestoneStatus;
  startDate: string | null;
  dueDate: string | null;
  completedAt: Date | null;
  position: number;
  totalTasks: number;
  completedTasks: number;
  progressPercent: number;
};

export async function listProjectMilestones(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<ProjectMilestoneItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "project:view");

  if (membership.role === "client") {
    const [pm] = await db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actorId)))
      .limit(1);
    if (!pm) {
      throw new AppError("FORBIDDEN", "You do not have access to this project.");
    }
  }

  const [msRows, taskCounts] = await Promise.all([
    db
      .select()
      .from(milestones)
      .where(
        and(eq(milestones.organizationId, organizationId), eq(milestones.projectId, projectId)),
      )
      .orderBy(asc(milestones.dueDate), asc(milestones.position))
      .limit(200),
    db
      .select({
        milestoneId: tasks.milestoneId,
        total: sql<number>`count(*)::int`,
        completed: sql<number>`count(*) filter (where ${tasks.status} = 'done')::int`,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.organizationId, organizationId),
          eq(tasks.projectId, projectId),
          isNull(tasks.parentTaskId),
        ),
      )
      .groupBy(tasks.milestoneId),
  ]);

  const countsMap = new Map(
    taskCounts
      .filter((r): r is { milestoneId: string; total: number; completed: number } =>
        Boolean(r.milestoneId),
      )
      .map((r) => [r.milestoneId, { total: r.total, completed: r.completed }]),
  );

  return msRows.map((ms) => {
    const counts = countsMap.get(ms.id);
    const totalTasks = counts?.total ?? 0;
    const completedTasks = counts?.completed ?? 0;
    const progressPercent =
      totalTasks > 0
        ? Math.round((completedTasks / totalTasks) * 100)
        : ms.status === "completed"
          ? 100
          : 0;
    return {
      id: ms.id,
      projectId: ms.projectId,
      name: ms.name,
      description: ms.description,
      status: ms.status,
      startDate: ms.startDate,
      dueDate: ms.dueDate,
      completedAt: ms.completedAt,
      position: ms.position,
      totalTasks,
      completedTasks,
      progressPercent,
    };
  });
}

async function assertCanManageProjectMilestones(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<typeof projects.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  if (hasPermission(membership.role, "milestone:manage") || project.leadId === actorId) {
    return project;
  }

  const [pm] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actorId)))
    .limit(1);

  if (pm?.role === "lead") {
    return project;
  }

  throw new AppError(
    "FORBIDDEN",
    "Only Owners, Admins, Managers, or the Project Lead can manage milestones.",
  );
}

export async function createMilestone(
  actorId: string,
  input: CreateMilestoneInput,
): Promise<typeof milestones.$inferSelect> {
  const project = await assertCanManageProjectMilestones(
    actorId,
    input.organizationId,
    input.projectId,
  );

  return db.transaction(async (tx) => {
    const [maxRow] = await tx
      .select({ maxPos: sql<number>`coalesce(max(${milestones.position}), -1)::int` })
      .from(milestones)
      .where(eq(milestones.projectId, project.id));

    const milestoneId = createId("mls");
    const [created] = await tx
      .insert(milestones)
      .values({
        id: milestoneId,
        organizationId: input.organizationId,
        projectId: project.id,
        name: input.name,
        description: input.description || null,
        status: input.status,
        startDate: input.startDate || null,
        dueDate: input.dueDate || null,
        completedAt: input.status === "completed" ? new Date() : null,
        position: (maxRow?.maxPos ?? -1) + 1,
        createdById: actorId,
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "milestone",
        entityId: milestoneId,
        action: "milestone.created",
        summary: `Added milestone "${created.name}" to ${project.key}`,
        metadata: { projectId: project.id, projectKey: project.key, dueDate: created.dueDate },
      },
      tx,
    );

    return created;
  });
}

export async function updateMilestone(
  actorId: string,
  input: UpdateMilestoneInput,
): Promise<typeof milestones.$inferSelect> {
  const [existing] = await db
    .select()
    .from(milestones)
    .where(
      and(
        eq(milestones.id, input.milestoneId),
        eq(milestones.organizationId, input.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Milestone not found.");
  }

  await assertCanManageProjectMilestones(actorId, input.organizationId, existing.projectId);

  const nextStatus = input.status ?? existing.status;
  const statusChanged = nextStatus !== existing.status;
  const completedAt =
    nextStatus === "completed"
      ? (existing.completedAt ?? new Date())
      : statusChanged
        ? null
        : existing.completedAt;

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(milestones)
      .set({
        name: input.name !== undefined ? input.name : existing.name,
        description:
          input.description !== undefined ? input.description || null : existing.description,
        status: nextStatus,
        startDate: input.startDate !== undefined ? input.startDate || null : existing.startDate,
        dueDate: input.dueDate !== undefined ? input.dueDate || null : existing.dueDate,
        completedAt,
      })
      .where(
        and(eq(milestones.id, existing.id), eq(milestones.organizationId, input.organizationId)),
      )
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "milestone",
        entityId: updated.id,
        action: "milestone.updated",
        summary: statusChanged
          ? `Marked milestone "${updated.name}" as ${MILESTONE_STATUS_META[updated.status].label}`
          : `Updated milestone "${updated.name}"`,
        metadata: { projectId: updated.projectId, status: updated.status },
      },
      tx,
    );

    return updated;
  });
}

export async function deleteMilestone(
  actorId: string,
  organizationId: string,
  milestoneId: string,
): Promise<{ projectId: string }> {
  const [existing] = await db
    .select()
    .from(milestones)
    .where(and(eq(milestones.id, milestoneId), eq(milestones.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Milestone not found.");
  }

  await assertCanManageProjectMilestones(actorId, organizationId, existing.projectId);

  await db.transaction(async (tx) => {
    await tx
      .delete(milestones)
      .where(and(eq(milestones.id, existing.id), eq(milestones.organizationId, organizationId)));

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "milestone",
        entityId: existing.id,
        action: "milestone.deleted",
        summary: `Deleted milestone "${existing.name}"`,
        metadata: { projectId: existing.projectId },
      },
      tx,
    );
  });

  return { projectId: existing.projectId };
}
