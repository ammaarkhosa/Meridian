import "server-only";

import { and, desc, eq, isNull, or, sql } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import {
  approvals,
  type ApprovalStatus,
  type AutomationActionType,
  automationRules,
  automationRuns,
  type AutomationRunStatus,
  type AutomationTriggerType,
  organizationMembers,
  type ProjectHealth,
  projects,
  type TaskPriority,
  tasks,
  type TaskStatus,
  user,
} from "@/db/schema";
import { formatMoney } from "@/lib/format";
import {
  AUTOMATION_ACTION_META,
  AUTOMATION_TRIGGER_META,
  type CreateAutomationRuleInput,
  type ToggleAutomationRuleInput,
} from "@/lib/validations/operations";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { createNotification } from "./notification.service";
import { requireWorkspaceContextById } from "./organization.service";

export type AutomationRuleListItem = {
  id: string;
  projectId: string | null;
  projectKey: string | null;
  projectName: string | null;
  name: string;
  description: string | null;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  triggerConfig: Record<string, unknown>;
  actionType: AutomationActionType;
  actionConfig: Record<string, unknown>;
  runCount: number;
  lastRunAt: Date | null;
  createdByName: string | null;
  createdAt: Date;
};

export type AutomationRunListItem = {
  id: string;
  ruleId: string;
  ruleName: string;
  triggerEvent: string;
  entityType: string;
  entityId: string;
  status: AutomationRunStatus;
  summary: string;
  errorMessage: string | null;
  createdAt: Date;
};

export type AutomationEvent =
  | {
      type: "task_status_changed";
      organizationId: string;
      organizationSlug: string;
      projectId: string;
      projectKey: string;
      projectName: string;
      actorId: string;
      taskId: string;
      taskKey: string;
      taskTitle: string;
      fromStatus: TaskStatus;
      toStatus: TaskStatus;
    }
  | {
      type: "task_created";
      organizationId: string;
      organizationSlug: string;
      projectId: string;
      projectKey: string;
      projectName: string;
      actorId: string;
      taskId: string;
      taskKey: string;
      taskTitle: string;
      priority: TaskPriority;
    }
  | {
      type: "approval_decided";
      organizationId: string;
      organizationSlug: string;
      projectId: string;
      projectKey: string;
      projectName: string;
      actorId: string;
      approvalId: string;
      approvalTitle: string;
      decision: Exclude<ApprovalStatus, "pending" | "canceled">;
    }
  | {
      type: "expense_logged";
      organizationId: string;
      organizationSlug: string;
      projectId: string;
      projectKey: string;
      projectName: string;
      actorId: string;
      expenseId: string;
      amountCents: number;
      currency: string;
      description: string;
    };

function parseAmountToCents(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.]/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

export async function listAutomationRules(
  actorId: string,
  organizationId: string,
): Promise<AutomationRuleListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "automation:view");

  const rows = await db
    .select({
      rule: automationRules,
      projectKey: projects.key,
      projectName: projects.name,
      createdByName: user.name,
    })
    .from(automationRules)
    .leftJoin(projects, eq(automationRules.projectId, projects.id))
    .leftJoin(user, eq(automationRules.createdById, user.id))
    .where(eq(automationRules.organizationId, organizationId))
    .orderBy(desc(automationRules.createdAt))
    .limit(100);

  return rows.map((r) => ({
    id: r.rule.id,
    projectId: r.rule.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    name: r.rule.name,
    description: r.rule.description,
    enabled: r.rule.enabled,
    triggerType: r.rule.triggerType,
    triggerConfig: r.rule.triggerConfig,
    actionType: r.rule.actionType,
    actionConfig: r.rule.actionConfig,
    runCount: r.rule.runCount,
    lastRunAt: r.rule.lastRunAt,
    createdByName: r.createdByName,
    createdAt: r.rule.createdAt,
  }));
}

export async function listAutomationRuns(
  actorId: string,
  organizationId: string,
  limit = 40,
): Promise<AutomationRunListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "automation:view");

  const rows = await db
    .select({
      run: automationRuns,
      ruleName: automationRules.name,
    })
    .from(automationRuns)
    .innerJoin(automationRules, eq(automationRuns.ruleId, automationRules.id))
    .where(eq(automationRuns.organizationId, organizationId))
    .orderBy(desc(automationRuns.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));

  return rows.map((r) => ({
    id: r.run.id,
    ruleId: r.run.ruleId,
    ruleName: r.ruleName,
    triggerEvent: r.run.triggerEvent,
    entityType: r.run.entityType,
    entityId: r.run.entityId,
    status: r.run.status,
    summary: r.run.summary,
    errorMessage: r.run.errorMessage,
    createdAt: r.run.createdAt,
  }));
}

export async function createAutomationRule(
  actorId: string,
  input: CreateAutomationRuleInput,
): Promise<typeof automationRules.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "automation:manage",
    "Only Owners, Admins, and Managers can create workflow automations.",
  );

  const projectId = input.projectId || null;
  if (projectId) {
    const [proj] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.organizationId, input.organizationId)))
      .limit(1);
    if (!proj) {
      throw new AppError("NOT_FOUND", "Selected project was not found in this workspace.");
    }
  }

  const targetUserId = input.actionTargetUserId || null;
  if (targetUserId) {
    const [member] = await db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, input.organizationId),
          eq(organizationMembers.userId, targetUserId),
          eq(organizationMembers.status, "active"),
        ),
      )
      .limit(1);
    if (!member) {
      throw new AppError("NOT_FOUND", "Selected action target is not an active workspace member.");
    }
  }

  if (input.actionType === "assign_task" && !targetUserId) {
    throw new AppError("VALIDATION", "Select a workspace member to assign tasks to.");
  }

  const triggerConfig: Record<string, unknown> = {};
  if (input.triggerType === "task_status_changed" && input.triggerToStatus) {
    triggerConfig.toStatus = input.triggerToStatus;
  }
  if (input.triggerType === "task_created" && input.triggerPriority) {
    triggerConfig.priority = input.triggerPriority;
  }
  if (input.triggerType === "approval_decided" && input.triggerDecision) {
    triggerConfig.decision = input.triggerDecision;
  }
  if (input.triggerType === "expense_logged") {
    const minCents = parseAmountToCents(input.triggerMinAmount);
    if (minCents !== null) {
      triggerConfig.minAmountCents = minCents;
    }
  }

  const actionConfig: Record<string, unknown> = {};
  if (targetUserId) actionConfig.targetUserId = targetUserId;
  if (input.actionMessage) actionConfig.message = input.actionMessage;
  if (input.actionType === "update_project_health") {
    actionConfig.health = input.actionProjectHealth || "at_risk";
  }

  return db.transaction(async (tx) => {
    const id = createId("aut");
    const [created] = await tx
      .insert(automationRules)
      .values({
        id,
        organizationId: input.organizationId,
        projectId,
        name: input.name,
        description: input.description || null,
        enabled: input.enabled ?? true,
        triggerType: input.triggerType,
        triggerConfig,
        actionType: input.actionType,
        actionConfig,
        createdById: actorId,
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "automation",
        entityId: id,
        action: "automation.created",
        summary: `Created workflow automation "${created.name}" (${AUTOMATION_TRIGGER_META[created.triggerType].label} -> ${AUTOMATION_ACTION_META[created.actionType].label})`,
        metadata: { projectId, triggerType: created.triggerType, actionType: created.actionType },
      },
      tx,
    );

    return created;
  });
}

export async function toggleAutomationRule(
  actorId: string,
  input: ToggleAutomationRuleInput,
): Promise<typeof automationRules.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "automation:manage",
    "Only Owners, Admins, and Managers can update workflow automations.",
  );

  const [existing] = await db
    .select()
    .from(automationRules)
    .where(
      and(
        eq(automationRules.id, input.ruleId),
        eq(automationRules.organizationId, input.organizationId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Automation rule not found.");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(automationRules)
      .set({ enabled: input.enabled })
      .where(
        and(
          eq(automationRules.id, existing.id),
          eq(automationRules.organizationId, input.organizationId),
        ),
      )
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "automation",
        entityId: existing.id,
        action: input.enabled ? "automation.enabled" : "automation.paused",
        summary: `${input.enabled ? "Enabled" : "Paused"} workflow automation "${existing.name}"`,
        metadata: { enabled: input.enabled },
      },
      tx,
    );

    return updated;
  });
}

export async function deleteAutomationRule(
  actorId: string,
  organizationId: string,
  ruleId: string,
): Promise<void> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "automation:manage",
    "Only Owners, Admins, and Managers can delete workflow automations.",
  );

  const [existing] = await db
    .select()
    .from(automationRules)
    .where(and(eq(automationRules.id, ruleId), eq(automationRules.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Automation rule not found.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(automationRules)
      .where(
        and(
          eq(automationRules.id, existing.id),
          eq(automationRules.organizationId, organizationId),
        ),
      );
    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "automation",
        entityId: existing.id,
        action: "automation.deleted",
        summary: `Deleted workflow automation "${existing.name}"`,
      },
      tx,
    );
  });
}

function matchesTriggerConfig(
  rule: typeof automationRules.$inferSelect,
  event: AutomationEvent,
): boolean {
  const cfg = rule.triggerConfig ?? {};
  switch (event.type) {
    case "task_status_changed": {
      const expected = typeof cfg.toStatus === "string" ? cfg.toStatus : null;
      return !expected || expected === event.toStatus;
    }
    case "task_created": {
      const expected = typeof cfg.priority === "string" ? cfg.priority : null;
      return !expected || expected === event.priority;
    }
    case "approval_decided": {
      const expected = typeof cfg.decision === "string" ? cfg.decision : null;
      return !expected || expected === event.decision;
    }
    case "expense_logged": {
      const minCents = typeof cfg.minAmountCents === "number" ? cfg.minAmountCents : 0;
      return event.amountCents >= minCents;
    }
  }
}

function describeEvent(event: AutomationEvent): {
  entityType: string;
  entityId: string;
  subject: string;
  href: string;
} {
  switch (event.type) {
    case "task_status_changed":
      return {
        entityType: "task",
        entityId: event.taskId,
        subject: `${event.taskKey} ("${event.taskTitle}") moved to ${event.toStatus}`,
        href: `${routes.workspaceProject(event.organizationSlug, event.projectId)}?tab=tasks&task=${event.taskId}`,
      };
    case "task_created":
      return {
        entityType: "task",
        entityId: event.taskId,
        subject: `${event.taskKey} ("${event.taskTitle}") created (${event.priority})`,
        href: `${routes.workspaceProject(event.organizationSlug, event.projectId)}?tab=tasks&task=${event.taskId}`,
      };
    case "approval_decided":
      return {
        entityType: "approval",
        entityId: event.approvalId,
        subject: `Approval "${event.approvalTitle}" marked ${event.decision}`,
        href: routes.workspaceApprovals(event.organizationSlug),
      };
    case "expense_logged":
      return {
        entityType: "expense",
        entityId: event.expenseId,
        subject: `${formatMoney(event.amountCents, event.currency)} expense on ${event.projectKey}: ${event.description}`,
        href: routes.workspaceBudgets(event.organizationSlug),
      };
  }
}

/**
 * Evaluates and runs matching enabled automation rules for an operational event.
 * Per-rule failures are captured in `automation_runs` so core business mutations never roll back.
 */
export async function evaluateAutomations(event: AutomationEvent): Promise<number> {
  const rules = await db
    .select()
    .from(automationRules)
    .where(
      and(
        eq(automationRules.organizationId, event.organizationId),
        eq(automationRules.triggerType, event.type),
        eq(automationRules.enabled, true),
        or(isNull(automationRules.projectId), eq(automationRules.projectId, event.projectId)),
      ),
    )
    .limit(100);

  if (rules.length === 0) return 0;

  const eventInfo = describeEvent(event);
  let executedCount = 0;

  // Resolve project lead lazily only when a rule lacks an explicit target user.
  let cachedProjectLeadId: string | null | undefined;
  async function getProjectLeadId(): Promise<string | null> {
    if (cachedProjectLeadId !== undefined) return cachedProjectLeadId;
    const [proj] = await db
      .select({ leadId: projects.leadId })
      .from(projects)
      .where(
        and(eq(projects.id, event.projectId), eq(projects.organizationId, event.organizationId)),
      )
      .limit(1);
    cachedProjectLeadId = proj?.leadId ?? null;
    return cachedProjectLeadId;
  }

  for (const rule of rules) {
    if (!matchesTriggerConfig(rule, event)) {
      continue;
    }

    const actionCfg = rule.actionConfig ?? {};
    let status: AutomationRunStatus = "succeeded";
    let summary = "";
    let errorMessage: string | null = null;

    try {
      switch (rule.actionType) {
        case "notify_user": {
          const explicitTarget =
            typeof actionCfg.targetUserId === "string" ? actionCfg.targetUserId : null;
          const recipientId = explicitTarget || (await getProjectLeadId());
          if (!recipientId) {
            status = "skipped";
            summary = "No target user or project lead configured for notification.";
          } else {
            const customMsg =
              typeof actionCfg.message === "string" && actionCfg.message.trim().length > 0
                ? actionCfg.message.trim()
                : eventInfo.subject;
            // Insert directly so automation notifications fire reliably even when triggered by the recipient.
            await createNotification({
              organizationId: event.organizationId,
              userId: recipientId,
              actorId: recipientId === event.actorId ? null : event.actorId,
              type: "system",
              title: `[Automation] ${rule.name}`,
              body: customMsg,
              href: eventInfo.href,
            });
            summary = `Sent notification for ${eventInfo.subject}`;
          }
          break;
        }

        case "assign_task": {
          if (event.type !== "task_created" && event.type !== "task_status_changed") {
            status = "skipped";
            summary = "Assign task action only applies to task triggers.";
          } else {
            const targetUserId =
              typeof actionCfg.targetUserId === "string" ? actionCfg.targetUserId : null;
            if (!targetUserId) {
              status = "skipped";
              summary = "No target assignee configured.";
            } else {
              await db
                .update(tasks)
                .set({ assigneeId: targetUserId })
                .where(
                  and(eq(tasks.id, event.taskId), eq(tasks.organizationId, event.organizationId)),
                );
              await createNotification({
                organizationId: event.organizationId,
                userId: targetUserId,
                actorId: targetUserId === event.actorId ? null : event.actorId,
                type: "task_assigned",
                title: `[Automation] Assigned ${event.taskKey}: ${event.taskTitle}`,
                body: `${event.projectKey} · ${event.projectName}`,
                href: eventInfo.href,
              });
              summary = `Auto-assigned ${event.taskKey} via "${rule.name}"`;
            }
          }
          break;
        }

        case "create_approval": {
          const explicitApprover =
            typeof actionCfg.targetUserId === "string" ? actionCfg.targetUserId : null;
          const approverId = explicitApprover || (await getProjectLeadId());
          if (!approverId) {
            status = "skipped";
            summary = "No approver or project lead available to create approval.";
          } else {
            const approvalId = createId("apr");
            const approvalTitle =
              typeof actionCfg.message === "string" && actionCfg.message.trim().length > 0
                ? actionCfg.message.trim()
                : `Review: ${eventInfo.subject}`;
            await db.insert(approvals).values({
              id: approvalId,
              organizationId: event.organizationId,
              projectId: event.projectId,
              entityType: "deliverable",
              title: approvalTitle,
              description: `Automatically opened by rule "${rule.name}" (${eventInfo.subject}).`,
              status: "pending",
              requestedById: event.actorId,
              approverId,
            });
            await createNotification({
              organizationId: event.organizationId,
              userId: approverId,
              actorId: approverId === event.actorId ? null : event.actorId,
              type: "approval_requested",
              title: `Approval requested: ${approvalTitle}`,
              body: `${event.projectKey} · Opened by automation "${rule.name}"`,
              href: routes.workspaceApprovals(event.organizationSlug),
            });
            summary = `Opened approval "${approvalTitle}"`;
          }
          break;
        }

        case "update_project_health": {
          const rawHealth = typeof actionCfg.health === "string" ? actionCfg.health : "at_risk";
          const nextHealth: ProjectHealth =
            rawHealth === "on_track" || rawHealth === "off_track" ? rawHealth : "at_risk";
          await db
            .update(projects)
            .set({ health: nextHealth })
            .where(
              and(
                eq(projects.id, event.projectId),
                eq(projects.organizationId, event.organizationId),
              ),
            );
          summary = `Updated ${event.projectKey} health to ${nextHealth.replace("_", " ")}`;
          break;
        }
      }
    } catch {
      status = "failed";
      errorMessage = "Automation execution failed. Check the rule settings and retry.";
      summary = `Failed executing "${rule.name}"`;
    }

    await db.insert(automationRuns).values({
      id: createId("run"),
      organizationId: event.organizationId,
      ruleId: rule.id,
      triggerEvent: event.type,
      entityType: eventInfo.entityType,
      entityId: eventInfo.entityId,
      status,
      summary,
      errorMessage,
    });

    if (status === "succeeded") {
      await db
        .update(automationRules)
        .set({
          runCount: sql`${automationRules.runCount} + 1`,
          lastRunAt: new Date(),
        })
        .where(
          and(
            eq(automationRules.id, rule.id),
            eq(automationRules.organizationId, event.organizationId),
          ),
        );
      executedCount += 1;
    }
  }

  return executedCount;
}
