"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  addProjectMemberSchema,
  createProjectSchema,
  removeProjectMemberSchema,
  updateProjectMemberSchema,
  updateProjectSchema,
} from "@/lib/validations/project";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  addProjectMember,
  createProject,
  removeProjectMember,
  updateProject,
  updateProjectMember,
} from "@/server/services/project.service";
import { getSession } from "@/server/session";

export async function createProjectAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; key: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to create projects.");
    }

    const parsed = createProjectSchema.parse(input);
    guardAction(session.user.id, "createProject", parsed, { workspaceSlug });
    const created = await createProject(session.user.id, parsed);

    revalidatePath(routes.workspaceProjects(workspaceSlug));
    revalidatePath(routes.workspaceClients(workspaceSlug));
    if (created.clientId) {
      revalidatePath(routes.workspaceClient(workspaceSlug, created.clientId));
    }
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok({ id: created.id, key: created.key, name: created.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateProjectAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; key: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update projects.");
    }

    const parsed = updateProjectSchema.parse(input);
    guardAction(session.user.id, "updateProject", parsed, { workspaceSlug });
    const updated = await updateProject(session.user.id, parsed);

    revalidatePath(routes.workspaceProjects(workspaceSlug));
    revalidatePath(routes.workspaceProject(workspaceSlug, updated.id));
    revalidatePath(routes.workspaceClients(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok({ id: updated.id, key: updated.key, name: updated.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function addProjectMemberAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to assign project members.");
    }

    const parsed = addProjectMemberSchema.parse(input);
    guardAction(session.user.id, "addProjectMember", parsed, { workspaceSlug });
    const created = await addProjectMember(session.user.id, parsed);

    revalidatePath(routes.workspaceProject(workspaceSlug, parsed.projectId));
    revalidatePath(routes.workspaceProjects(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    return ok({ id: created.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateProjectMemberAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update project assignments.");
    }

    const parsed = updateProjectMemberSchema.parse(input);
    guardAction(session.user.id, "updateProjectMember", parsed, { workspaceSlug });
    await updateProjectMember(session.user.id, parsed);

    revalidatePath(routes.workspaceProject(workspaceSlug, parsed.projectId));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeProjectMemberAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to remove project members.");
    }

    const parsed = removeProjectMemberSchema.parse(input);
    guardAction(session.user.id, "removeProjectMember", parsed, { workspaceSlug });
    await removeProjectMember(
      session.user.id,
      parsed.organizationId,
      parsed.projectId,
      parsed.projectMemberId,
    );

    revalidatePath(routes.workspaceProject(workspaceSlug, parsed.projectId));
    revalidatePath(routes.workspaceProjects(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}
