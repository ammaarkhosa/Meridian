"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  createExpenseSchema,
  createTimeEntrySchema,
  deleteExpenseSchema,
  deleteTimeEntrySchema,
  reviewExpenseSchema,
  reviewTimeEntrySchema,
} from "@/lib/validations/finance";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  createExpense,
  createTimeEntry,
  deleteExpense,
  deleteTimeEntry,
  reviewExpense,
  reviewTimeEntry,
} from "@/server/services/finance.service";
import { getSession } from "@/server/session";

function revalidateFinancePaths(workspaceSlug: string, projectId: string) {
  revalidatePath(routes.workspaceTime(workspaceSlug));
  revalidatePath(routes.workspaceBudgets(workspaceSlug));
  revalidatePath(routes.workspaceProject(workspaceSlug, projectId));
  revalidatePath(routes.workspaceActivity(workspaceSlug));
  revalidatePath(routes.workspace(workspaceSlug));
}

export async function createTimeEntryAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to log time.");

    const parsed = createTimeEntrySchema.parse(input);
    guardAction(session.user.id, "createTimeEntry", parsed, { workspaceSlug });
    const created = await createTimeEntry(session.user.id, parsed);

    revalidateFinancePaths(workspaceSlug, created.projectId);
    return ok({ id: created.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function reviewTimeEntryAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to review time entries.");

    const parsed = reviewTimeEntrySchema.parse(input);
    guardAction(session.user.id, "reviewTimeEntry", parsed, { workspaceSlug });
    const updated = await reviewTimeEntry(
      session.user.id,
      parsed.organizationId,
      parsed.entryId,
      parsed.decision,
    );

    revalidateFinancePaths(workspaceSlug, updated.projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteTimeEntryAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete time entries.");

    const parsed = deleteTimeEntrySchema.parse(input);
    guardAction(session.user.id, "deleteTimeEntry", parsed, { workspaceSlug });
    const { projectId } = await deleteTimeEntry(
      session.user.id,
      parsed.organizationId,
      parsed.entryId,
    );

    revalidateFinancePaths(workspaceSlug, projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function createExpenseAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to record expenses.");

    const parsed = createExpenseSchema.parse(input);
    guardAction(session.user.id, "createExpense", parsed, { workspaceSlug });
    const created = await createExpense(session.user.id, parsed);

    revalidateFinancePaths(workspaceSlug, created.projectId);
    return ok({ id: created.id });
  } catch (error) {
    return toActionError(error);
  }
}

export async function reviewExpenseAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to review expenses.");

    const parsed = reviewExpenseSchema.parse(input);
    guardAction(session.user.id, "reviewExpense", parsed, { workspaceSlug });
    const updated = await reviewExpense(
      session.user.id,
      parsed.organizationId,
      parsed.expenseId,
      parsed.decision,
    );

    revalidateFinancePaths(workspaceSlug, updated.projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteExpenseAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to delete expenses.");

    const parsed = deleteExpenseSchema.parse(input);
    guardAction(session.user.id, "deleteExpense", parsed, { workspaceSlug });
    const { projectId } = await deleteExpense(
      session.user.id,
      parsed.organizationId,
      parsed.expenseId,
    );

    revalidateFinancePaths(workspaceSlug, projectId);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}
