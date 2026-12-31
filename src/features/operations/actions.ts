"use server";

import { revalidatePath } from "next/cache";

import { routes } from "@/config/site";
import {
  createAutomationRuleSchema,
  generateInsightSchema,
  toggleAutomationRuleSchema,
} from "@/lib/validations/operations";
import { recordIdSchema } from "@/lib/validations/common";
import { guardAction } from "@/server/lib/action-guard";
import { type ActionResult, ok, toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import {
  createAutomationRule,
  deleteAutomationRule,
  toggleAutomationRule,
} from "@/server/services/automation.service";
import { generateExecutiveInsight, type InsightListItem } from "@/server/services/insight.service";
import { getSession } from "@/server/session";

function revalidateOperationsPaths(workspaceSlug: string) {
  revalidatePath(routes.workspaceAutomations(workspaceSlug));
  revalidatePath(routes.workspaceReports(workspaceSlug));
  revalidatePath(routes.workspaceActivity(workspaceSlug));
  revalidatePath(routes.workspace(workspaceSlug), "layout");
}

export async function createAutomationRuleAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to manage automations.");

    const parsed = createAutomationRuleSchema.parse(input);
    guardAction(session.user.id, "createAutomationRule", parsed, { workspaceSlug });
    const created = await createAutomationRule(session.user.id, parsed);

    revalidateOperationsPaths(workspaceSlug);
    return ok({ id: created.id, name: created.name });
  } catch (error) {
    return toActionError(error);
  }
}

export async function toggleAutomationRuleAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<{ id: string; enabled: boolean }>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to manage automations.");

    const parsed = toggleAutomationRuleSchema.parse(input);
    guardAction(session.user.id, "toggleAutomationRule", parsed, { workspaceSlug });
    const updated = await toggleAutomationRule(session.user.id, parsed);

    revalidateOperationsPaths(workspaceSlug);
    return ok({ id: updated.id, enabled: updated.enabled });
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteAutomationRuleAction(
  organizationId: string,
  ruleId: string,
  workspaceSlug: string,
): Promise<ActionResult<void>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to manage automations.");

    recordIdSchema.parse(organizationId);
    recordIdSchema.parse(ruleId);
    guardAction(
      session.user.id,
      "deleteAutomationRule",
      { organizationId, ruleId },
      { workspaceSlug },
    );
    await deleteAutomationRule(session.user.id, organizationId, ruleId);

    revalidateOperationsPaths(workspaceSlug);
    return ok(undefined);
  } catch (error) {
    return toActionError(error);
  }
}

export async function generateExecutiveInsightAction(
  input: unknown,
  workspaceSlug: string,
): Promise<ActionResult<InsightListItem>> {
  try {
    const session = await getSession();
    if (!session) throw new AppError("UNAUTHENTICATED", "Sign in to generate insights.");

    const parsed = generateInsightSchema.parse(input);
    guardAction(session.user.id, "generateExecutiveInsight", parsed, { workspaceSlug });
    const insight = await generateExecutiveInsight(
      session.user.id,
      parsed.organizationId,
      parsed.projectId,
    );

    revalidateOperationsPaths(workspaceSlug);
    return ok(insight);
  } catch (error) {
    return toActionError(error);
  }
}
