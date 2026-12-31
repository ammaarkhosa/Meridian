"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  inviteMemberSchema,
  removeMemberSchema,
  revokeInvitationSchema,
  updateMemberRoleSchema,
} from "@/lib/validations/workspace";
import { invitationTokenSchema } from "@/lib/validations/common";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  acceptInvitation,
  inviteMember,
  removeMember,
  revokeInvitation,
  updateMemberRole,
} from "@/server/services/member.service";
import { getSession } from "@/server/session";

export async function inviteMemberAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; email: string; invitePath: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to invite team members.");
    }

    const parsed = inviteMemberSchema.parse(input);
    guardAction(session.user.id, "inviteMember", parsed, { workspaceSlug });
    const result = await inviteMember(session.user.id, parsed);

    revalidatePath(routes.workspaceTeam(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok({ id: result.id, email: result.email, invitePath: result.invitePath });
  } catch (error) {
    return toActionError(error);
  }
}

export async function revokeInvitationAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to manage invitations.");
    }

    const parsed = revokeInvitationSchema.parse(input);
    guardAction(session.user.id, "revokeInvitation", parsed, { workspaceSlug });
    await revokeInvitation(session.user.id, parsed.organizationId, parsed.invitationId);

    revalidatePath(routes.workspaceTeam(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function acceptInvitationAction(
  token: string,
): Promise<ActionResult<{ organizationSlug: string; organizationName: string }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to accept this invitation.");
    }

    invitationTokenSchema.parse(token);
    guardAction(session.user.id, "acceptInvitation", { token });
    const result = await acceptInvitation(session.user.id, session.user.email, token);
    revalidatePath("/", "layout");
    return ok(result);
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateMemberRoleAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to update member roles.");
    }

    const parsed = updateMemberRoleSchema.parse(input);
    guardAction(session.user.id, "updateMemberRole", parsed, { workspaceSlug });
    await updateMemberRole(session.user.id, parsed.organizationId, parsed.memberId, parsed.role);

    revalidatePath(routes.workspaceTeam(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function removeMemberAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ removedSelf: boolean }>> {
  try {
    const session = await getSession();
    if (!session) {
      throw new AppError("UNAUTHENTICATED", "Sign in to remove members.");
    }

    const parsed = removeMemberSchema.parse(input);
    guardAction(session.user.id, "removeMember", parsed, { workspaceSlug });
    const result = await removeMember(session.user.id, parsed.organizationId, parsed.memberId);

    revalidatePath(routes.workspaceTeam(workspaceSlug));
    revalidatePath(routes.workspaceActivity(workspaceSlug));
    revalidatePath(routes.workspace(workspaceSlug));
    revalidatePath("/", "layout");
    return ok(result);
  } catch (error) {
    return toActionError(error);
  }
}
