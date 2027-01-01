import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import {
  milestones,
  organizationMembers,
  projectMembers,
  projects,
  taskDependencies,
  type TaskPriority,
  tasks,
  type TaskStatus,
  user,
} from "@/db/schema";
import {
  type CreateTaskInput,
  type MoveTaskInput,
  TASK_STATUS_META,
  type UpdateTaskInput,
} from "@/lib/validations/task";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { evaluateAutomations } from "./automation.service";
import { createNotification } from "./notification.service";
import { requireWorkspaceContextById } from "./organization.service";

export type TaskSubtaskSummary = {
  id: string;
  key: string;
  number: number;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: { id: string; name: string } | null;
  dueDate: string | null;
};

export type TaskDependencyRef = {
  dependencyId: string;
  taskId: string;
  key: string;
  title: string;
  status: TaskStatus;
};

export type ProjectTaskItem = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  key: string;
  number: number;
  parentTaskId: string | null;
  milestoneId: string | null;
  milestoneName: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  assignee: { id: string; name: string } | null;
  reporter: { id: string; name: string } | null;
  startDate: string | null;
  dueDate: string | null;
  estimatedMinutes: number | null;
  position: number;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  subtasks: TaskSubtaskSummary[];
  blockedBy: TaskDependencyRef[];
  blocks: TaskDependencyRef[];
  isBlocked: boolean;
};

async function assertProjectVisibleToActor(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<{
  project: typeof projects.$inferSelect;
  workspaceRole: Awaited<ReturnType<typeof requireWorkspaceContextById>>["membership"]["role"];
  isProjectLead: boolean;
}> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "task:view");

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  const [pm] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, actorId)))
    .limit(1);

  if (membership.role === "client" && !pm) {
    throw new AppError("FORBIDDEN", "You do not have access to this project.");
  }

  return {
    project,
    workspaceRole: membership.role,
    isProjectLead: pm?.role === "lead" || project.leadId === actorId,
  };
}

function hydrateTasks(
  rows: Array<{
    task: typeof tasks.$inferSelect;
    projectKey: string;
    projectName: string;
    milestoneName: string | null;
    assigneeName: string | null;
    reporterName: string | null;
  }>,
  depRows: Array<{ id: string; taskId: string; dependsOnTaskId: string }>,
): ProjectTaskItem[] {
  const byId = new Map(
    rows.map((r) => [
      r.task.id,
      {
        id: r.task.id,
        key: `${r.projectKey}-${r.task.number}`,
        title: r.task.title,
        status: r.task.status,
      },
    ]),
  );

  const subtasksByParent = new Map<string, TaskSubtaskSummary[]>();
  for (const r of rows) {
    if (!r.task.parentTaskId) continue;
    const list = subtasksByParent.get(r.task.parentTaskId) ?? [];
    list.push({
      id: r.task.id,
      key: `${r.projectKey}-${r.task.number}`,
      number: r.task.number,
      title: r.task.title,
      status: r.task.status,
      priority: r.task.priority,
      assignee:
        r.task.assigneeId && r.assigneeName
          ? { id: r.task.assigneeId, name: r.assigneeName }
          : null,
      dueDate: r.task.dueDate,
    });
    subtasksByParent.set(r.task.parentTaskId, list);
  }

  const blockedByMap = new Map<string, TaskDependencyRef[]>();
  const blocksMap = new Map<string, TaskDependencyRef[]>();
  for (const dep of depRows) {
    const blocker = byId.get(dep.dependsOnTaskId);
    const blocked = byId.get(dep.taskId);
    if (blocker) {
      const list = blockedByMap.get(dep.taskId) ?? [];
      list.push({
        dependencyId: dep.id,
        taskId: blocker.id,
        key: blocker.key,
        title: blocker.title,
        status: blocker.status,
      });
      blockedByMap.set(dep.taskId, list);
    }
    if (blocked) {
      const list = blocksMap.get(dep.dependsOnTaskId) ?? [];
      list.push({
        dependencyId: dep.id,
        taskId: blocked.id,
        key: blocked.key,
        title: blocked.title,
        status: blocked.status,
      });
      blocksMap.set(dep.dependsOnTaskId, list);
    }
  }

  return rows
    .filter((r) => r.task.parentTaskId === null)
    .map((r) => {
      const blockedBy = blockedByMap.get(r.task.id) ?? [];
      const blocks = blocksMap.get(r.task.id) ?? [];
      const isBlocked =
        r.task.status !== "done" &&
        r.task.status !== "canceled" &&
        blockedBy.some((b) => b.status !== "done");

      return {
        id: r.task.id,
        projectId: r.task.projectId,
        projectKey: r.projectKey,
        projectName: r.projectName,
        key: `${r.projectKey}-${r.task.number}`,
        number: r.task.number,
        parentTaskId: r.task.parentTaskId,
        milestoneId: r.task.milestoneId,
        milestoneName: r.milestoneName,
        title: r.task.title,
        description: r.task.description,
        status: r.task.status,
        priority: r.task.priority,
        assignee:
          r.task.assigneeId && r.assigneeName
            ? { id: r.task.assigneeId, name: r.assigneeName }
            : null,
        reporter:
          r.task.reporterId && r.reporterName
            ? { id: r.task.reporterId, name: r.reporterName }
            : null,
        startDate: r.task.startDate,
        dueDate: r.task.dueDate,
        estimatedMinutes: r.task.estimatedMinutes,
        position: r.task.position,
        completedAt: r.task.completedAt,
        createdAt: r.task.createdAt,
        updatedAt: r.task.updatedAt,
        subtasks: subtasksByParent.get(r.task.id) ?? [],
        blockedBy,
        blocks,
        isBlocked,
      };
    });
}

export async function listProjectTasks(
  actorId: string,
  organizationId: string,
  projectId: string,
): Promise<ProjectTaskItem[]> {
  await assertProjectVisibleToActor(actorId, organizationId, projectId);

  const [taskRows, depRows, usersRows] = await Promise.all([
    db
      .select({
        task: tasks,
        projectKey: projects.key,
        projectName: projects.name,
        milestoneName: milestones.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(tasks.projectId, projects.id))
      .leftJoin(milestones, eq(tasks.milestoneId, milestones.id))
      .where(and(eq(tasks.organizationId, organizationId), eq(tasks.projectId, projectId)))
      .orderBy(asc(tasks.position), asc(tasks.number))
      .limit(1000),
    db
      .select({
        id: taskDependencies.id,
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .where(
        and(
          eq(taskDependencies.organizationId, organizationId),
          eq(taskDependencies.projectId, projectId),
        ),
      )
      .limit(2000),
    db
      .select({ id: user.id, name: user.name })
      .from(organizationMembers)
      .innerJoin(user, eq(organizationMembers.userId, user.id))
      .where(eq(organizationMembers.organizationId, organizationId))
      .limit(500),
  ]);

  const userMap = new Map(usersRows.map((u) => [u.id, u]));

  const enriched = taskRows.map((r) => {
    const assignee = r.task.assigneeId ? userMap.get(r.task.assigneeId) : undefined;
    const reporter = r.task.reporterId ? userMap.get(r.task.reporterId) : undefined;
    return {
      ...r,
      assigneeName: assignee?.name ?? null,
      reporterName: reporter?.name ?? null,
    };
  });

  return hydrateTasks(enriched, depRows);
}

export async function listWorkspaceTasks(
  actorId: string,
  organizationId: string,
): Promise<ProjectTaskItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "task:view");

  const filters = [eq(tasks.organizationId, organizationId)];

  if (membership.role === "client") {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    if (assigned.length === 0) return [];
    filters.push(
      inArray(
        tasks.projectId,
        assigned.map((a) => a.projectId),
      ),
    );
  }

  const [taskRows, depRows, usersRows] = await Promise.all([
    db
      .select({
        task: tasks,
        projectKey: projects.key,
        projectName: projects.name,
        milestoneName: milestones.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(tasks.projectId, projects.id))
      .leftJoin(milestones, eq(tasks.milestoneId, milestones.id))
      .where(and(...filters))
      .orderBy(desc(tasks.updatedAt), asc(tasks.number))
      .limit(1000),
    db
      .select({
        id: taskDependencies.id,
        taskId: taskDependencies.taskId,
        dependsOnTaskId: taskDependencies.dependsOnTaskId,
      })
      .from(taskDependencies)
      .where(eq(taskDependencies.organizationId, organizationId))
      .limit(3000),
    db
      .select({ id: user.id, name: user.name })
      .from(organizationMembers)
      .innerJoin(user, eq(organizationMembers.userId, user.id))
      .where(eq(organizationMembers.organizationId, organizationId))
      .limit(500),
  ]);

  const userMap = new Map(usersRows.map((u) => [u.id, u]));

  const enriched = taskRows.map((r) => {
    const assignee = r.task.assigneeId ? userMap.get(r.task.assigneeId) : undefined;
    const reporter = r.task.reporterId ? userMap.get(r.task.reporterId) : undefined;
    return {
      ...r,
      assigneeName: assignee?.name ?? null,
      reporterName: reporter?.name ?? null,
    };
  });

  return hydrateTasks(enriched, depRows);
}

export async function createTask(
  actorId: string,
  input: CreateTaskInput,
): Promise<typeof tasks.$inferSelect & { key: string }> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  const { project, workspaceRole } = await assertProjectVisibleToActor(
    actorId,
    input.organizationId,
    input.projectId,
  );
  void membership;
  assertPermission(
    workspaceRole,
    "task:create",
    "You do not have permission to create tasks in this workspace.",
  );

  // Validate optional parentTaskId (must belong to same project and not itself be a subtask)
  const parentTaskId = input.parentTaskId || null;
  if (parentTaskId) {
    const [parent] = await db
      .select({ id: tasks.id, parentTaskId: tasks.parentTaskId })
      .from(tasks)
      .where(and(eq(tasks.id, parentTaskId), eq(tasks.projectId, project.id)))
      .limit(1);
    if (!parent) {
      throw new AppError("NOT_FOUND", "Parent task not found in this project.");
    }
    if (parent.parentTaskId) {
      throw new AppError("VALIDATION", "Subtasks cannot be nested more than one level deep.");
    }
  }

  // Validate optional milestoneId
  const milestoneId = input.milestoneId || null;
  if (milestoneId) {
    const [ms] = await db
      .select({ id: milestones.id })
      .from(milestones)
      .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, project.id)))
      .limit(1);
    if (!ms) {
      throw new AppError("NOT_FOUND", "Selected milestone does not belong to this project.");
    }
  }

  // Validate optional assignee belongs to workspace
  const assigneeId = input.assigneeId || null;
  if (assigneeId) {
    const [member] = await db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, input.organizationId),
          eq(organizationMembers.userId, assigneeId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .limit(1);
    if (!member) {
      throw new AppError("NOT_FOUND", "Selected assignee is not an active workspace member.");
    }
  }

  const result = await db.transaction(async (tx) => {
    const [maxRow] = await tx
      .select({
        maxNumber: sql<number>`coalesce(max(${tasks.number}), 0)::int`,
        maxPos: sql<number>`coalesce(max(${tasks.position}) filter (where ${tasks.status} = ${input.status} and ${tasks.parentTaskId} is null), -1)::int`,
      })
      .from(tasks)
      .where(eq(tasks.projectId, project.id));

    const nextNumber = (maxRow?.maxNumber ?? 0) + 1;
    const nextPosition = (maxRow?.maxPos ?? -1) + 1;
    const taskId = createId("tsk");
    const taskKey = `${project.key}-${nextNumber}`;

    const [created] = await tx
      .insert(tasks)
      .values({
        id: taskId,
        organizationId: input.organizationId,
        projectId: project.id,
        parentTaskId,
        milestoneId,
        number: nextNumber,
        title: input.title,
        description: input.description || null,
        status: input.status,
        priority: input.priority,
        assigneeId,
        reporterId: actorId,
        startDate: input.startDate || null,
        dueDate: input.dueDate || null,
        estimatedMinutes: input.estimatedMinutes ?? null,
        position: nextPosition,
        completedAt: input.status === "done" ? new Date() : null,
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "task",
        entityId: taskId,
        action: "task.created",
        summary: parentTaskId
          ? `Added subtask ${taskKey}: "${created.title}"`
          : `Created task ${taskKey}: "${created.title}"`,
        metadata: {
          projectId: project.id,
          projectKey: project.key,
          taskKey,
          status: created.status,
          parentTaskId,
        },
      },
      tx,
    );

    if (assigneeId) {
      await createNotification(
        {
          organizationId: input.organizationId,
          userId: assigneeId,
          actorId,
          type: "task_assigned",
          title: `Assigned ${taskKey}: ${created.title}`,
          body: `${project.key} · ${project.name}`,
          href: `${routes.workspaceProject(organization.slug, project.id)}?tab=tasks&task=${taskId}`,
        },
        tx,
      );
    }

    return { ...created, key: taskKey };
  });

  await evaluateAutomations({
    type: "task_created",
    organizationId: input.organizationId,
    organizationSlug: organization.slug,
    projectId: project.id,
    projectKey: project.key,
    projectName: project.name,
    actorId,
    taskId: result.id,
    taskKey: result.key,
    taskTitle: result.title,
    priority: result.priority,
  });

  return result;
}

export async function updateTask(
  actorId: string,
  input: UpdateTaskInput,
): Promise<typeof tasks.$inferSelect & { key: string }> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(membership.role, "task:edit", "You do not have permission to edit tasks.");

  const [existing] = await db
    .select({ task: tasks, projectKey: projects.key, projectName: projects.name })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.id, input.taskId), eq(tasks.organizationId, input.organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }

  if (input.milestoneId) {
    const [ms] = await db
      .select({ id: milestones.id })
      .from(milestones)
      .where(
        and(
          eq(milestones.id, input.milestoneId),
          eq(milestones.projectId, existing.task.projectId),
        ),
      )
      .limit(1);
    if (!ms) {
      throw new AppError("NOT_FOUND", "Selected milestone does not belong to this project.");
    }
  }

  if (input.assigneeId) {
    const [member] = await db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, input.organizationId),
          eq(organizationMembers.userId, input.assigneeId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .limit(1);
    if (!member) {
      throw new AppError("NOT_FOUND", "Selected assignee is not an active workspace member.");
    }
  }

  const nextStatus = input.status ?? existing.task.status;
  const statusChanged = nextStatus !== existing.task.status;
  const completedAt =
    nextStatus === "done"
      ? (existing.task.completedAt ?? new Date())
      : statusChanged
        ? null
        : existing.task.completedAt;

  const taskKey = `${existing.projectKey}-${existing.task.number}`;

  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(tasks)
      .set({
        title: input.title !== undefined ? input.title : existing.task.title,
        description:
          input.description !== undefined ? input.description || null : existing.task.description,
        status: nextStatus,
        priority: input.priority !== undefined ? input.priority : existing.task.priority,
        assigneeId:
          input.assigneeId !== undefined ? input.assigneeId || null : existing.task.assigneeId,
        milestoneId:
          input.milestoneId !== undefined ? input.milestoneId || null : existing.task.milestoneId,
        startDate:
          input.startDate !== undefined ? input.startDate || null : existing.task.startDate,
        dueDate: input.dueDate !== undefined ? input.dueDate || null : existing.task.dueDate,
        estimatedMinutes:
          input.estimatedMinutes !== undefined
            ? input.estimatedMinutes
            : existing.task.estimatedMinutes,
        completedAt,
      })
      .where(and(eq(tasks.id, existing.task.id), eq(tasks.organizationId, input.organizationId)))
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "task",
        entityId: updated.id,
        action: statusChanged ? "task.status_changed" : "task.updated",
        summary: statusChanged
          ? `Moved ${taskKey} ("${updated.title}") to ${TASK_STATUS_META[updated.status].label}`
          : `Updated task ${taskKey}: "${updated.title}"`,
        metadata: {
          projectId: updated.projectId,
          taskKey,
          previousStatus: existing.task.status,
          status: updated.status,
        },
      },
      tx,
    );

    return { ...updated, key: taskKey };
  });

  if (statusChanged) {
    await evaluateAutomations({
      type: "task_status_changed",
      organizationId: input.organizationId,
      organizationSlug: organization.slug,
      projectId: result.projectId,
      projectKey: existing.projectKey,
      projectName: existing.projectName,
      actorId,
      taskId: result.id,
      taskKey: result.key,
      taskTitle: result.title,
      fromStatus: existing.task.status,
      toStatus: result.status,
    });
  }

  return result;
}

export async function moveTask(
  actorId: string,
  input: MoveTaskInput,
): Promise<{ id: string; projectId: string; status: TaskStatus; position: number }> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(membership.role, "task:edit", "You do not have permission to move tasks.");

  const [existing] = await db
    .select({ task: tasks, projectKey: projects.key, projectName: projects.name })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.id, input.taskId), eq(tasks.organizationId, input.organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }

  const statusChanged = existing.task.status !== input.status;
  const taskKey = `${existing.projectKey}-${existing.task.number}`;

  const moved = await db.transaction(async (tx) => {
    let targetPosition = input.position;
    if (targetPosition === undefined) {
      const [maxRow] = await tx
        .select({
          maxPos: sql<number>`coalesce(max(${tasks.position}), -1)::int`,
        })
        .from(tasks)
        .where(
          and(
            eq(tasks.organizationId, input.organizationId),
            eq(tasks.projectId, existing.task.projectId),
            eq(tasks.status, input.status),
            isNull(tasks.parentTaskId),
          ),
        );
      targetPosition = (maxRow?.maxPos ?? -1) + 1;
    }

    const completedAt =
      input.status === "done"
        ? (existing.task.completedAt ?? new Date())
        : statusChanged
          ? null
          : existing.task.completedAt;

    const [updated] = await tx
      .update(tasks)
      .set({ status: input.status, position: targetPosition, completedAt })
      .where(and(eq(tasks.id, existing.task.id), eq(tasks.organizationId, input.organizationId)))
      .returning();

    if (statusChanged) {
      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "task",
          entityId: updated.id,
          action: "task.status_changed",
          summary: `Moved ${taskKey} ("${updated.title}") to ${TASK_STATUS_META[updated.status].label}`,
          metadata: {
            projectId: updated.projectId,
            taskKey,
            previousStatus: existing.task.status,
            status: updated.status,
          },
        },
        tx,
      );
    }

    return {
      id: updated.id,
      projectId: updated.projectId,
      status: updated.status,
      position: updated.position,
      title: updated.title,
    };
  });

  if (statusChanged) {
    await evaluateAutomations({
      type: "task_status_changed",
      organizationId: input.organizationId,
      organizationSlug: organization.slug,
      projectId: moved.projectId,
      projectKey: existing.projectKey,
      projectName: existing.projectName,
      actorId,
      taskId: moved.id,
      taskKey,
      taskTitle: moved.title,
      fromStatus: existing.task.status,
      toStatus: moved.status,
    });
  }

  return {
    id: moved.id,
    projectId: moved.projectId,
    status: moved.status,
    position: moved.position,
  };
}

export async function deleteTask(
  actorId: string,
  organizationId: string,
  taskId: string,
): Promise<{ projectId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [existing] = await db
    .select({ task: tasks, projectKey: projects.key, projectLeadId: projects.leadId })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.id, taskId), eq(tasks.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }

  const canDelete =
    hasPermission(membership.role, "task:delete") ||
    existing.task.reporterId === actorId ||
    existing.projectLeadId === actorId;

  if (!canDelete) {
    throw new AppError(
      "FORBIDDEN",
      "Only Managers, Admins, Owners, the Project Lead, or the task creator can delete this task.",
    );
  }

  const taskKey = `${existing.projectKey}-${existing.task.number}`;

  await db.transaction(async (tx) => {
    await tx
      .delete(tasks)
      .where(and(eq(tasks.id, existing.task.id), eq(tasks.organizationId, organizationId)));

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "task",
        entityId: existing.task.id,
        action: "task.deleted",
        summary: `Deleted task ${taskKey}: "${existing.task.title}"`,
        metadata: { projectId: existing.task.projectId, taskKey },
      },
      tx,
    );
  });

  return { projectId: existing.task.projectId };
}

/**
 * Adds a prerequisite dependency (`taskId` depends on `dependsOnTaskId`).
 * Runs graph reachability to guarantee the project dependency graph stays a DAG (no cycles).
 */
export async function addTaskDependency(
  actorId: string,
  organizationId: string,
  taskId: string,
  dependsOnTaskId: string,
): Promise<{ id: string; projectId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "task:edit",
    "You do not have permission to edit dependencies.",
  );

  if (taskId === dependsOnTaskId) {
    throw new AppError("VALIDATION", "A task cannot depend on itself.");
  }

  const pair = await db
    .select({ task: tasks, projectKey: projects.key })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(
      and(eq(tasks.organizationId, organizationId), inArray(tasks.id, [taskId, dependsOnTaskId])),
    );

  const blocked = pair.find((r) => r.task.id === taskId);
  const blocker = pair.find((r) => r.task.id === dependsOnTaskId);

  if (!blocked || !blocker || blocked.task.projectId !== blocker.task.projectId) {
    throw new AppError("NOT_FOUND", "Both tasks must belong to the same project.");
  }

  const projectId = blocked.task.projectId;
  const existingDeps = await db
    .select({ taskId: taskDependencies.taskId, dependsOnTaskId: taskDependencies.dependsOnTaskId })
    .from(taskDependencies)
    .where(
      and(
        eq(taskDependencies.projectId, projectId),
        eq(taskDependencies.organizationId, organizationId),
      ),
    )
    .limit(3000);

  if (existingDeps.some((d) => d.taskId === taskId && d.dependsOnTaskId === dependsOnTaskId)) {
    throw new AppError("CONFLICT", "This dependency already exists.");
  }

  // Cycle check: if `dependsOnTaskId` already (transitively) depends on `taskId`, adding `taskId -> dependsOnTaskId` creates a cycle.
  const adjacency = new Map<string, string[]>();
  for (const d of existingDeps) {
    const list = adjacency.get(d.taskId) ?? [];
    list.push(d.dependsOnTaskId);
    adjacency.set(d.taskId, list);
  }
  const visited = new Set<string>();
  const stack = [dependsOnTaskId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === taskId) {
      throw new AppError(
        "CONFLICT",
        "Adding this dependency would create a circular dependency chain.",
      );
    }
    if (visited.has(current)) continue;
    visited.add(current);
    for (const next of adjacency.get(current) ?? []) {
      stack.push(next);
    }
  }

  const blockedKey = `${blocked.projectKey}-${blocked.task.number}`;
  const blockerKey = `${blocker.projectKey}-${blocker.task.number}`;

  return db.transaction(async (tx) => {
    const depId = createId("dep");
    await tx.insert(taskDependencies).values({
      id: depId,
      organizationId,
      projectId,
      taskId,
      dependsOnTaskId,
      createdById: actorId,
    });

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "task",
        entityId: taskId,
        action: "task.dependency_added",
        summary: `Marked ${blockedKey} as blocked by ${blockerKey}`,
        metadata: { projectId, blockedKey, blockerKey },
      },
      tx,
    );

    return { id: depId, projectId };
  });
}

export async function removeTaskDependency(
  actorId: string,
  organizationId: string,
  taskId: string,
  dependsOnTaskId: string,
): Promise<{ projectId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "task:edit",
    "You do not have permission to edit dependencies.",
  );

  const [dep] = await db
    .select()
    .from(taskDependencies)
    .where(
      and(
        eq(taskDependencies.organizationId, organizationId),
        eq(taskDependencies.taskId, taskId),
        eq(taskDependencies.dependsOnTaskId, dependsOnTaskId),
      ),
    )
    .limit(1);

  if (!dep) {
    throw new AppError("NOT_FOUND", "Dependency not found.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(taskDependencies)
      .where(
        and(eq(taskDependencies.id, dep.id), eq(taskDependencies.organizationId, organizationId)),
      );

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "task",
        entityId: taskId,
        action: "task.dependency_removed",
        summary: "Removed a task dependency",
        metadata: { projectId: dep.projectId, taskId, dependsOnTaskId },
      },
      tx,
    );
  });

  return { projectId: dep.projectId };
}
