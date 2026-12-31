"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  createMilestoneSchema,
  createTaskCommentSchema,
  createTaskSchema,
  deleteMilestoneSchema,
  deleteTaskCommentSchema,
  deleteTaskSchema,
  moveTaskSchema,
  taskDependencySchema,
  updateMilestoneSchema,
  updateTaskSchema,
} from "@/lib/validations/task";
import { recordIdSchema } from "@/lib/validations/common";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  createTaskComment,
  deleteTaskComment,
  listTaskComments,
  type TaskCommentItem,
} from "@/server/services/comment.service";
import {
  createMilestone,
  deleteMilestone,
  updateMilestone,
} from "@/server/services/milestone.service";
import {
  addTaskDependency,
  createTask,
  deleteTask,
  moveTask,
  removeTaskDependency,
  updateTask,
} from "@/server/services/task.service";
import { getSession } from "@/server/session";

function revalidateTaskPaths(workspaceSlug: string, projectId: string) {
  revalidatePath(routes.workspaceProject(workspaceSlug, projectId));
  revalidatePath(routes.workspaceTasks(workspaceSlug));
  revalidatePath(routes.workspaceProjects(workspaceSlug));
  revalidatePath(routes.workspaceActivity(workspaceSlug));
  revalidatePath(routes.workspace(workspaceSlug));
}

export async function createTaskAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; key: string; title: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to create tasks.");

    const parsed = createTaskSchema.parse(input);
    guardAction(session.user.id, "createTask", parsed, { workspaceSlug });
    const created = await createTask(session.user.id, parsed);

    revalidateTaskPaths(workspaceSlug, created.projectId);
    return ok({ id: created.id, key: created.key, title: created.title });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateTaskAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; key: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to update tasks.");

    const parsed = updateTaskSchema.parse(input);
    guardAction(session.user.id, "updateTask", parsed, { workspaceSlug });
    const updated = await updateTask(session.user.id, parsed);

    revalidateTaskPaths(workspaceSlug, updated.projectId);
    return ok({ id: updated.id, key: updated.key });
  } catch (error) {
    return toActionError(error);
  }
}

export async function moveTaskAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; status: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to move tasks.");

    const parsed = moveTaskSchema.parse(input);
    guardAction(session.user.id, "moveTask", parsed, { workspaceSlug });
    const moved = await moveTask(session.user.id, parsed);

    revalidateTaskPaths(workspaceSlug, moved.projectId);
    return ok({ id: moved.id, status: moved.status });
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteTaskAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete tasks.");

    const parsed = deleteTaskSchema.parse(input);
    guardAction(session.user.id, "deleteTask", parsed, { workspaceSlug });
    const { projectId } = await deleteTask(session.user.id, parsed.organizationId, parsed.taskId);

    revalidateTaskPaths(workspaceSlug, projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function addTaskDependencyAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to manage dependencies.");

    const parsed = taskDependencySchema.parse(input);
    guardAction(session.user.id, "addTaskDependency", parsed, { workspaceSlug });
    const result = await addTaskDependency(
      session.user.id,
      parsed.organizationId,
      parsed.taskId,
      parsed.dependsOnTaskId,
    );

    revalidateTaskPaths(workspaceSlug, result.projectId);
    return ok({ id: result.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeTaskDependencyAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to manage dependencies.");

    const parsed = taskDependencySchema.parse(input);
    guardAction(session.user.id, "removeTaskDependency", parsed, { workspaceSlug });
    const result = await removeTaskDependency(
      session.user.id,
      parsed.organizationId,
      parsed.taskId,
      parsed.dependsOnTaskId,
    );

    revalidateTaskPaths(workspaceSlug, result.projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function createMilestoneAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to create milestones.");

    const parsed = createMilestoneSchema.parse(input);
    guardAction(session.user.id, "createMilestone", parsed, { workspaceSlug });
    const created = await createMilestone(session.user.id, parsed);

    revalidateTaskPaths(workspaceSlug, created.projectId);
    return ok({ id: created.id, name: created.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateMilestoneAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to update milestones.");

    const parsed = updateMilestoneSchema.parse(input);
    guardAction(session.user.id, "updateMilestone", parsed, { workspaceSlug });
    const updated = await updateMilestone(session.user.id, parsed);

    revalidateTaskPaths(workspaceSlug, updated.projectId);
    return ok({ id: updated.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteMilestoneAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete milestones.");

    const parsed = deleteMilestoneSchema.parse(input);
    guardAction(session.user.id, "deleteMilestone", parsed, { workspaceSlug });
    const { projectId } = await deleteMilestone(
      session.user.id,
      parsed.organizationId,
      parsed.milestoneId,
    );

    revalidateTaskPaths(workspaceSlug, projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function listTaskCommentsAction(
  organizationId: string,
  taskId: string,
): Promise<ActionResult<TaskCommentItem[]>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to view comments.");

    recordIdSchema.parse(organizationId);
    recordIdSchema.parse(taskId);
    guardAction(session.user.id, "listTaskComments", { organizationId, taskId });
    const items = await listTaskComments(session.user.id, organizationId, taskId);
    return ok(items);
  } catch (error) {
    return toActionError(error);
  }
}

export async function createTaskCommentAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<TaskCommentItem>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to post comments.");

    const parsed = createTaskCommentSchema.parse(input);
    guardAction(session.user.id, "createTaskComment", parsed, { workspaceSlug });
    const created = await createTaskComment(session.user.id, parsed);

    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspaceInbox(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug), "layout");
    return ok(created);
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteTaskCommentAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete comments.");

    const parsed = deleteTaskCommentSchema.parse(input);
    guardAction(session.user.id, "deleteTaskComment", parsed, { workspaceSlug });
    const { projectId } = await deleteTaskComment(
      session.user.id,
      parsed.organizationId,
      parsed.commentId,
    );

    revalidateTaskPaths(workspaceSlug, projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}
