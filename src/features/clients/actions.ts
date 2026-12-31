"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  archiveClientSchema,
  createClientSchema,
  updateClientPipelineSchema,
  updateClientSchema,
} from "@/lib/validations/client";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  archiveClient,
  createClient,
  updateClient,
  updateClientPipeline,
} from "@/server/services/client.service";
import { getSession } from "@/server/session";

export async function createClientAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; name: string; code: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to create clients.");
    }

    const parsed = createClientSchema.parse(input);
    guardAction(session.user.id, "createClient", parsed, { workspaceSlug });
    const created = await createClient(session.user.id, parsed);

    revalidatePath(routes.workspaceClients(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok({ id: created.id, name: created.name, code: created.code });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateClientAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update clients.");
    }

    const parsed = updateClientSchema.parse(input);
    guardAction(session.user.id, "updateClient", parsed, { workspaceSlug });
    const updated = await updateClient(session.user.id, parsed);

    revalidatePath(routes.workspaceClients(workspaceSlug));
    revalidatePath(routes.workspaceClient(workspaceSlug, updated.id));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok({ id: updated.id, name: updated.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function archiveClientAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to archive clients.");
    }

    const parsed = archiveClientSchema.parse(input);
    guardAction(session.user.id, "archiveClient", parsed, { workspaceSlug });
    await archiveClient(session.user.id, parsed.organizationId, parsed.clientId);

    revalidatePath(routes.workspaceClients(workspaceSlug));
    revalidatePath(routes.workspaceClient(workspaceSlug, parsed.clientId));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateClientPipelineAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; pipelineStage: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update client pipeline.");
    }

    const parsed = updateClientPipelineSchema.parse(input);
    guardAction(session.user.id, "updateClientPipeline", parsed, { workspaceSlug });
    const updated = await updateClientPipeline(session.user.id, parsed);

    revalidatePath(routes.workspaceClients(workspaceSlug));
    revalidatePath(routes.workspaceClient(workspaceSlug, updated.id));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    return ok({ id: updated.id, pipelineStage: updated.pipelineStage });
  } catch (error) {
    return toActionError(error);
  }
}
