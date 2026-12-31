"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  cancelApprovalSchema,
  createApprovalSchema,
  createDocumentSchema,
  decideApprovalSchema,
  deleteDocumentSchema,
  restoreDocumentVersionSchema,
  updateDocumentSchema,
} from "@/lib/validations/governance";
import { recordIdSchema } from "@/lib/validations/common";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  cancelApproval,
  createApprovalRequest,
  decideApproval,
} from "@/server/services/approval.service";
import {
  createDocument,
  deleteDocument,
  restoreDocumentVersion,
  updateDocument,
} from "@/server/services/document.service";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/server/services/notification.service";
import { getSession } from "@/server/session";

function revalidateGovernancePaths(workspaceSlug: string, documentId?: string) {
  revalidatePath(routes.workspaceDocuments(workspaceSlug));
  if (documentId) {
    revalidatePath(routes.workspaceDocument(workspaceSlug, documentId));
  }
  revalidatePath(routes.workspaceApprovals(workspaceSlug));
  revalidatePath(routes.workspaceActivity(workspaceSlug));
  revalidatePath(routes.workspace(workspaceSlug), "layout");
}

export async function createDocumentAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; title: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to create documents.");

    const parsed = createDocumentSchema.parse(input);
    guardAction(session.user.id, "createDocument", parsed, { workspaceSlug });
    const created = await createDocument(session.user.id, parsed);

    revalidateGovernancePaths(workspaceSlug, created.id);
    return ok({ id: created.id, title: created.title });
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateDocumentAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; versionNumber: number; versionCreated: boolean }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to update documents.");

    const parsed = updateDocumentSchema.parse(input);
    guardAction(session.user.id, "updateDocument", parsed, { workspaceSlug });
    const { document, versionCreated } = await updateDocument(session.user.id, parsed);

    revalidateGovernancePaths(workspaceSlug, document.id);
    return ok({
      id: document.id,
      versionNumber: document.currentVersionNumber,
      versionCreated,
    });
  } catch (error) {
    return toActionError(error);
  }
}

export async function restoreDocumentVersionAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ versionNumber: number }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to restore versions.");

    const parsed = restoreDocumentVersionSchema.parse(input);
    guardAction(session.user.id, "restoreDocumentVersion", parsed, { workspaceSlug });
    const res = await restoreDocumentVersion(
      session.user.id,
      parsed.organizationId,
      parsed.documentId,
      parsed.versionId,
    );

    revalidateGovernancePaths(workspaceSlug, parsed.documentId);
    return ok(res);
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteDocumentAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete documents.");

    const parsed = deleteDocumentSchema.parse(input);
    guardAction(session.user.id, "deleteDocument", parsed, { workspaceSlug });
    await deleteDocument(session.user.id, parsed.organizationId, parsed.documentId);

    revalidateGovernancePaths(workspaceSlug);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function createApprovalAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to request approvals.");

    const parsed = createApprovalSchema.parse(input);
    guardAction(session.user.id, "createApproval", parsed, { workspaceSlug });
    const created = await createApprovalRequest(session.user.id, parsed);

    revalidateGovernancePaths(workspaceSlug, created.documentId ?? undefined);
    return ok({ id: created.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function decideApprovalAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to decide approvals.");

    const parsed = decideApprovalSchema.parse(input);
    guardAction(session.user.id, "decideApproval", parsed, { workspaceSlug });
    const updated = await decideApproval(session.user.id, parsed);

    revalidateGovernancePaths(workspaceSlug, updated.documentId ?? undefined);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function cancelApprovalAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to cancel approvals.");

    const parsed = cancelApprovalSchema.parse(input);
    guardAction(session.user.id, "cancelApproval", parsed, { workspaceSlug });
    await cancelApproval(session.user.id, parsed.organizationId, parsed.approvalId);

    revalidateGovernancePaths(workspaceSlug);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function markNotificationReadAction(
  organizationId: string,
  notificationId: string,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in first.");

    recordIdSchema.parse(organizationId);
    recordIdSchema.parse(notificationId);
    guardAction(
      session.user.id,
      "markNotificationRead",
      { organizationId, notificationId },
      { workspaceSlug },
    );
    await markNotificationRead(session.user.id, organizationId, notificationId);
    revalidatePath(routes.workspace(workspaceSlug), "layout");
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function markAllNotificationsReadAction(
  organizationId: string,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in first.");

    recordIdSchema.parse(organizationId);
    guardAction(session.user.id, "markAllNotificationsRead", { organizationId }, { workspaceSlug });
    await markAllNotificationsRead(session.user.id, organizationId);
    revalidatePath(routes.workspace(workspaceSlug), "layout");
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}
