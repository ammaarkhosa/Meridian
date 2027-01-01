import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import {
  organizationMembers,
  projectMembers,
  projects,
  taskComments,
  type TaskCommentVisibility,
  tasks,
  user,
} from "@/db/schema";
import { type CreateTaskCommentInput } from "@/lib/validations/task";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { createNotification } from "./notification.service";
import { requireWorkspaceContextById } from "./organization.service";

export type TaskCommentItem = {
  id: string;
  taskId: string;
  body: string;
  visibility: TaskCommentVisibility;
  authorId: string | null;
  authorName: string;
  createdAt: Date;
  canDelete: boolean;
};

export async function listTaskComments(
  actorId: string,
  organizationId: string,
  taskId: string,
): Promise<TaskCommentItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "task:view");

  const [taskRow] = await db
    .select({ id: tasks.id, projectId: tasks.projectId })
    .from(tasks)
    .where(and(eq(tasks.id, taskId), eq(tasks.organizationId, organizationId)))
    .limit(1);

  if (!taskRow) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }

  if (membership.role === "client") {
    const [pm] = await db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.projectId, taskRow.projectId), eq(projectMembers.userId, actorId)),
      )
      .limit(1);
    if (!pm) {
      throw new AppError("FORBIDDEN", "You do not have access to this project.");
    }
  }

  const filters = [
    eq(taskComments.organizationId, organizationId),
    eq(taskComments.taskId, taskId),
    ...(membership.role === "client"
      ? [eq(taskComments.visibility, "client_shared" as const)]
      : []),
  ];

  const rows = await db
    .select({
      comment: taskComments,
      authorName: user.name,
    })
    .from(taskComments)
    .leftJoin(user, eq(taskComments.authorId, user.id))
    .where(and(...filters))
    .orderBy(asc(taskComments.createdAt))
    .limit(200);

  const canModerate = hasPermission(membership.role, "project:manage");

  return rows.map((r) => ({
    id: r.comment.id,
    taskId: r.comment.taskId,
    body: r.comment.body,
    visibility: r.comment.visibility,
    authorId: r.comment.authorId,
    authorName: r.authorName ?? "Former member",
    createdAt: r.comment.createdAt,
    canDelete: canModerate || r.comment.authorId === actorId,
  }));
}

export async function createTaskComment(
  actorId: string,
  input: CreateTaskCommentInput,
): Promise<TaskCommentItem> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(membership.role, "task:view");

  const [taskRow] = await db
    .select({
      task: tasks,
      projectKey: projects.key,
      projectName: projects.name,
    })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .where(and(eq(tasks.id, input.taskId), eq(tasks.organizationId, input.organizationId)))
    .limit(1);

  if (!taskRow) {
    throw new AppError("NOT_FOUND", "Task not found.");
  }

  // External clients can comment ONLY on assigned projects, and always with `client_shared` visibility.
  if (membership.role === "client") {
    const [pm] = await db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, taskRow.task.projectId),
          eq(projectMembers.userId, actorId),
        ),
      )
      .limit(1);
    if (!pm) {
      throw new AppError("FORBIDDEN", "You do not have access to comment on this project.");
    }
  }

  const effectiveVisibility: TaskCommentVisibility =
    membership.role === "client" ? "client_shared" : input.visibility;
  const taskKey = `${taskRow.projectKey}-${taskRow.task.number}`;

  // Identify candidate recipients (assignee + reporter) and ensure internal notes never notify client users.
  const candidateIds = Array.from(
    new Set(
      [taskRow.task.assigneeId, taskRow.task.reporterId].filter((id): id is string => Boolean(id)),
    ),
  ).filter((id) => id !== actorId);

  let notifyUserIds: string[] = [];
  if (candidateIds.length > 0) {
    const memberRoles = await db
      .select({ userId: organizationMembers.userId, role: organizationMembers.role })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, input.organizationId),
          inArray(organizationMembers.userId, candidateIds),
          eq(organizationMembers.status, "active"),
        ),
      );
    notifyUserIds = memberRoles
      .filter((m) => effectiveVisibility === "client_shared" || m.role !== "client")
      .map((m) => m.userId);
  }

  const [created, [authorRow]] = await Promise.all([
    db.transaction(async (tx) => {
      const id = createId("cmt");
      const [row] = await tx
        .insert(taskComments)
        .values({
          id,
          organizationId: input.organizationId,
          projectId: taskRow.task.projectId,
          taskId: taskRow.task.id,
          authorId: actorId,
          body: input.body,
          visibility: effectiveVisibility,
        })
        .returning();

      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "task",
          entityId: taskRow.task.id,
          action: "task.commented",
          summary: `Commented on ${taskKey} (${effectiveVisibility === "internal" ? "internal note" : "shared reply"})`,
          metadata: {
            projectId: taskRow.task.projectId,
            taskKey,
            commentId: id,
            visibility: effectiveVisibility,
          },
        },
        tx,
      );

      for (const recipientId of notifyUserIds) {
        await createNotification(
          {
            organizationId: input.organizationId,
            userId: recipientId,
            actorId,
            type: "system",
            title: `New comment on ${taskKey}: ${taskRow.task.title}`,
            body: input.body.slice(0, 140),
            href: `${routes.workspaceProject(organization.slug, taskRow.task.projectId)}?tab=tasks&task=${taskRow.task.id}`,
          },
          tx,
        );
      }

      return row;
    }),
    db.select({ name: user.name }).from(user).where(eq(user.id, actorId)).limit(1),
  ]);

  return {
    id: created.id,
    taskId: created.taskId,
    body: created.body,
    visibility: created.visibility,
    authorId: created.authorId,
    authorName: authorRow?.name ?? "You",
    createdAt: created.createdAt,
    canDelete: true,
  };
}

export async function deleteTaskComment(
  actorId: string,
  organizationId: string,
  commentId: string,
): Promise<{ projectId: string; taskId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [existing] = await db
    .select()
    .from(taskComments)
    .where(and(eq(taskComments.id, commentId), eq(taskComments.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Comment not found.");
  }

  const canDelete =
    hasPermission(membership.role, "project:manage") || existing.authorId === actorId;
  if (!canDelete) {
    throw new AppError("FORBIDDEN", "You do not have permission to delete this comment.");
  }

  await db
    .delete(taskComments)
    .where(and(eq(taskComments.id, existing.id), eq(taskComments.organizationId, organizationId)));
  return { projectId: existing.projectId, taskId: existing.taskId };
}
