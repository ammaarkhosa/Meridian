import { z } from "zod";

import { optionalRecordId, recordIdSchema, textValue } from "./common";

export const AUTOMATION_TRIGGER_VALUES = [
  "task_status_changed",
  "task_created",
  "approval_decided",
  "expense_logged",
] as const;

export const AUTOMATION_ACTION_VALUES = [
  "notify_user",
  "assign_task",
  "create_approval",
  "update_project_health",
] as const;

export const AUTOMATION_TRIGGER_META: Record<
  (typeof AUTOMATION_TRIGGER_VALUES)[number],
  { label: string; description: string }
> = {
  task_status_changed: {
    label: "Task status changed",
    description: "Fires when a task transitions into a specific workflow status.",
  },
  task_created: {
    label: "Task created",
    description: "Fires whenever a new task is created (optionally filtered by priority).",
  },
  approval_decided: {
    label: "Approval decided",
    description: "Fires when an approval is approved, rejected, or has changes requested.",
  },
  expense_logged: {
    label: "Expense logged",
    description: "Fires when an expense meets or exceeds a currency amount threshold.",
  },
};

export const AUTOMATION_ACTION_META: Record<
  (typeof AUTOMATION_ACTION_VALUES)[number],
  { label: string; description: string }
> = {
  notify_user: {
    label: "Send in-app notification",
    description: "Notifies a designated team member (or project lead) immediately.",
  },
  assign_task: {
    label: "Assign task",
    description: "Automatically assigns the triggering task to a chosen workspace member.",
  },
  create_approval: {
    label: "Create approval request",
    description: "Opens a formal pending approval assigned to a designated approver.",
  },
  update_project_health: {
    label: "Update project health",
    description: "Sets the project's health indicator (On track, At risk, or Off track).",
  },
};

export const createAutomationRuleSchema = z.object({
  organizationId: recordIdSchema,
  projectId: optionalRecordId,
  name: textValue.trim().min(2, "Rule name must be at least 2 characters").max(120),
  description: textValue.trim().max(400).optional().nullable(),
  enabled: z.boolean().default(true),
  triggerType: z.enum(AUTOMATION_TRIGGER_VALUES),
  // Trigger filters (optional depending on triggerType)
  triggerToStatus: z
    .enum(["backlog", "todo", "in_progress", "in_review", "done", "canceled"])
    .optional()
    .nullable(),
  triggerPriority: z.enum(["urgent", "high", "medium", "low", "none"]).optional().nullable(),
  triggerDecision: z.enum(["approved", "changes_requested", "rejected"]).optional().nullable(),
  triggerMinAmount: textValue
    .trim()
    .max(11)
    .regex(/^(?:\d{1,8}(?:\.\d{1,2})?)?$/, "Enter a positive amount with up to two decimals")
    .nullish(),
  // Action parameters (optional depending on actionType)
  actionType: z.enum(AUTOMATION_ACTION_VALUES),
  actionTargetUserId: optionalRecordId,
  actionMessage: textValue.trim().max(240).optional().nullable(),
  actionProjectHealth: z.enum(["on_track", "at_risk", "off_track"]).optional().nullable(),
});

export const toggleAutomationRuleSchema = z.object({
  organizationId: recordIdSchema,
  ruleId: recordIdSchema,
  enabled: z.boolean(),
});

export const generateInsightSchema = z.object({
  organizationId: recordIdSchema,
  projectId: optionalRecordId,
});

export type CreateAutomationRuleInput = z.input<typeof createAutomationRuleSchema>;
export type ToggleAutomationRuleInput = z.infer<typeof toggleAutomationRuleSchema>;
export type GenerateInsightInput = z.infer<typeof generateInsightSchema>;
