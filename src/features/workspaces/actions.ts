"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import { createOrganizationSchema, updateOrganizationSchema } from "@/lib/validations/workspace";
import { recordIdSchema } from "@/lib/validations/common";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  createOrganization,
  setDefaultOrganization,
  updateOrganization,
} from "@/server/services/organization.service";
import { seedDemoWorkspaceData } from "@/server/services/seed-demo.service";
import { getSession } from "@/server/session";

export async function createOrganizationAction(
  input: unknown,
): Promise<ActionResult<{ id: string; slug: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to create a workspace.");
    }

    const parsed = createOrganizationSchema.parse(input);
    guardAction(session.user.id, "createOrganization", parsed);
    const created = await createOrganization(session.user.id, parsed);

    revalidatePath("/", "layout");
    return ok({ id: created.id, slug: created.slug, name: created.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateOrganizationAction(
  input: unknown,
): Promise<ActionResult<{ slug: string; name: string; slugChanged: boolean }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update workspace settings.");
    }

    const parsed = updateOrganizationSchema.parse(input);
    guardAction(session.user.id, "updateOrganization", parsed);
    const { organization, slugChanged } = await updateOrganization(session.user.id, parsed);

    revalidatePath(routes.workspace(organization.slug), "layout");
    revalidatePath("/", "layout");
    return ok({ slug: organization.slug, name: organization.name, slugChanged });
  } catch (error) {
    return toActionError(error);
  }
}

export async function switchDefaultOrganizationAction(
  organizationId: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to switch workspaces.");
    }
    recordIdSchema.parse(organizationId);
    guardAction(session.user.id, "switchDefaultOrganization", { organizationId });
    await setDefaultOrganization(session.user.id, organizationId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function seedDemoWorkspaceAction(
  organizationId: string,
  workspaceSlug: string,
): Promise<
  ActionResult<{ projectsCreated: number; tasksCreated: number; clientsCreated: number }>
> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to load sample data.");
    }

    recordIdSchema.parse(organizationId);
    guardAction(session.user.id, "seedDemoWorkspace", { organizationId }, { workspaceSlug });
    const res = await seedDemoWorkspaceData(session.user.id, organizationId);
    revalidatePath(routes.workspace(workspaceSlug), "layout");
    return ok(res);
  } catch (error) {
    return toActionError(error);
  }
}
