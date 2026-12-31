import { z } from "zod";

import { optionalCalendarDate, optionalRecordId, recordIdSchema, textValue } from "./common";

export const PROJECT_STATUS_VALUES = [
  "planning",
  "active",
  "on_hold",
  "completed",
  "archived",
] as const;

export const PROJECT_HEALTH_VALUES = ["on_track", "at_risk", "off_track"] as const;
export const PROJECT_PRIORITY_VALUES = ["low", "medium", "high", "urgent"] as const;
export const PROJECT_BILLING_VALUES = [
  "fixed_fee",
  "time_and_materials",
  "retainer",
  "non_billable",
] as const;
export const PROJECT_MEMBER_ROLE_VALUES = [
  "lead",
  "contributor",
  "reviewer",
  "client_viewer",
] as const;

export const PROJECT_STATUS_META: Record<
  (typeof PROJECT_STATUS_VALUES)[number],
  { label: string }
> = {
  planning: { label: "Planning" },
  active: { label: "Active" },
  on_hold: { label: "On hold" },
  completed: { label: "Completed" },
  archived: { label: "Archived" },
};

export const PROJECT_HEALTH_META: Record<
  (typeof PROJECT_HEALTH_VALUES)[number],
  { label: string; dotClass: string }
> = {
  on_track: { label: "On track", dotClass: "bg-success" },
  at_risk: { label: "At risk", dotClass: "bg-warning" },
  off_track: { label: "Off track", dotClass: "bg-destructive" },
};

export const PROJECT_PRIORITY_META: Record<
  (typeof PROJECT_PRIORITY_VALUES)[number],
  { label: string }
> = {
  low: { label: "Low" },
  medium: { label: "Medium" },
  high: { label: "High" },
  urgent: { label: "Urgent" },
};

export const PROJECT_BILLING_META: Record<
  (typeof PROJECT_BILLING_VALUES)[number],
  { label: string }
> = {
  fixed_fee: { label: "Fixed fee" },
  time_and_materials: { label: "Time & materials" },
  retainer: { label: "Retainer" },
  non_billable: { label: "Non-billable" },
};

export const PROJECT_MEMBER_ROLE_META: Record<
  (typeof PROJECT_MEMBER_ROLE_VALUES)[number],
  { label: string; description: string }
> = {
  lead: {
    label: "Project Lead",
    description: "Owns delivery, milestones, and project team setup.",
  },
  contributor: {
    label: "Contributor",
    description: "Executes tasks, logs time, and uploads deliverables.",
  },
  reviewer: { label: "Reviewer", description: "Reviews deliverables, quality, and approvals." },
  client_viewer: {
    label: "Client Viewer",
    description: "External stakeholder with read & approval access to shared items.",
  },
};

export function generateProjectKey(name: string): string {
  const words = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 4);
  return words
    .slice(0, 4)
    .map((w) => w[0])
    .join("");
}

const optionalCents = z.number().int().min(0).max(1_000_000_000).nullable().optional();

export const projectKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Key must be 2–10 characters")
  .max(10, "Key must be 2–10 characters")
  .regex(/^[A-Z][A-Z0-9]*$/, "Start with a letter; use uppercase letters and numbers only");

export const createProjectSchema = z
  .object({
    organizationId: recordIdSchema,
    clientId: optionalRecordId,
    name: textValue.trim().min(2, "Enter a project name").max(120),
    key: projectKeySchema,
    description: textValue.trim().max(4000).optional().or(z.literal("")),
    status: z.enum(PROJECT_STATUS_VALUES).default("planning"),
    health: z.enum(PROJECT_HEALTH_VALUES).default("on_track"),
    priority: z.enum(PROJECT_PRIORITY_VALUES).default("medium"),
    billingModel: z.enum(PROJECT_BILLING_VALUES).default("time_and_materials"),
    budgetCents: optionalCents,
    hourlyRateCents: optionalCents,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code")
      .default("USD"),
    startDate: optionalCalendarDate.optional(),
    targetDate: optionalCalendarDate.optional(),
    leadId: optionalRecordId,
  })
  .refine(
    (data) => {
      if (data.startDate && data.targetDate) {
        return data.targetDate >= data.startDate;
      }
      return true;
    },
    { path: ["targetDate"], message: "Target date must be on or after the start date" },
  );

export const updateProjectSchema = z
  .object({
    organizationId: recordIdSchema,
    projectId: recordIdSchema,
    clientId: optionalRecordId,
    name: textValue.trim().min(2, "Enter a project name").max(120),
    key: projectKeySchema,
    description: textValue.trim().max(4000).optional().or(z.literal("")),
    status: z.enum(PROJECT_STATUS_VALUES),
    health: z.enum(PROJECT_HEALTH_VALUES),
    priority: z.enum(PROJECT_PRIORITY_VALUES),
    billingModel: z.enum(PROJECT_BILLING_VALUES),
    budgetCents: optionalCents,
    hourlyRateCents: optionalCents,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code"),
    startDate: optionalCalendarDate.optional(),
    targetDate: optionalCalendarDate.optional(),
    leadId: optionalRecordId,
  })
  .refine(
    (data) => {
      if (data.startDate && data.targetDate) {
        return data.targetDate >= data.startDate;
      }
      return true;
    },
    { path: ["targetDate"], message: "Target date must be on or after the start date" },
  );

export const addProjectMemberSchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  userId: recordIdSchema,
  role: z.enum(PROJECT_MEMBER_ROLE_VALUES).default("contributor"),
  allocationPercent: z.number().int().min(0).max(100).nullable().optional(),
  hourlyRateCents: optionalCents,
});

export const updateProjectMemberSchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  projectMemberId: recordIdSchema,
  role: z.enum(PROJECT_MEMBER_ROLE_VALUES),
  allocationPercent: z.number().int().min(0).max(100).nullable().optional(),
  hourlyRateCents: optionalCents,
});

export const removeProjectMemberSchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  projectMemberId: recordIdSchema,
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type AddProjectMemberInput = z.infer<typeof addProjectMemberSchema>;
export type UpdateProjectMemberInput = z.infer<typeof updateProjectMemberSchema>;
