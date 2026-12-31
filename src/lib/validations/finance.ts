import { z } from "zod";

import { calendarDate, optionalRecordId, recordIdSchema, textValue } from "./common";

export const TIME_ENTRY_STATUS_VALUES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "invoiced",
] as const;

export const EXPENSE_STATUS_VALUES = [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reimbursed",
] as const;

export const EXPENSE_CATEGORY_VALUES = [
  "software",
  "travel",
  "contractors",
  "equipment",
  "materials",
  "hosting",
  "other",
] as const;

export const TIME_STATUS_META: Record<
  (typeof TIME_ENTRY_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  draft: { label: "Draft", dotClass: "bg-muted-foreground/50" },
  submitted: { label: "Pending", dotClass: "bg-warning" },
  approved: { label: "Approved", dotClass: "bg-success" },
  rejected: { label: "Rejected", dotClass: "bg-destructive" },
  invoiced: { label: "Invoiced", dotClass: "bg-info" },
};

export const EXPENSE_STATUS_META: Record<
  (typeof EXPENSE_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  draft: { label: "Draft", dotClass: "bg-muted-foreground/50" },
  submitted: { label: "Pending", dotClass: "bg-warning" },
  approved: { label: "Approved", dotClass: "bg-success" },
  rejected: { label: "Rejected", dotClass: "bg-destructive" },
  reimbursed: { label: "Reimbursed", dotClass: "bg-info" },
};

export const EXPENSE_CATEGORY_META: Record<
  (typeof EXPENSE_CATEGORY_VALUES)[number],
  { label: string }
> = {
  software: { label: "Software & SaaS" },
  travel: { label: "Travel & Lodging" },
  contractors: { label: "Contractors" },
  equipment: { label: "Equipment" },
  materials: { label: "Materials" },
  hosting: { label: "Cloud & Hosting" },
  other: { label: "Other" },
};

export const createTimeEntrySchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  taskId: optionalRecordId,
  entryDate: calendarDate,
  durationMinutes: z
    .number()
    .int()
    .min(1, "Duration must be at least 1 minute")
    .max(24 * 60, "A single entry cannot exceed 24 hours"),
  description: textValue.trim().min(2, "Describe the work completed").max(500),
  billable: z.boolean().default(true),
  hourlyRateCents: z.number().int().min(0).max(10_000_000).optional().nullable(),
});

export const reviewTimeEntrySchema = z.object({
  organizationId: recordIdSchema,
  entryId: recordIdSchema,
  decision: z.enum(["approved", "rejected"]),
});

export const deleteTimeEntrySchema = z.object({
  organizationId: recordIdSchema,
  entryId: recordIdSchema,
});

export const createExpenseSchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  expenseDate: calendarDate,
  category: z.enum(EXPENSE_CATEGORY_VALUES).default("other"),
  vendor: textValue.trim().max(120).optional().or(z.literal("")),
  description: textValue.trim().min(2, "Enter an expense description").max(500),
  amountCents: z.number().int().min(1, "Amount must be greater than zero").max(1_000_000_000),
  billable: z.boolean().default(true),
  receiptReference: textValue.trim().max(200).optional().or(z.literal("")),
});

export const reviewExpenseSchema = z.object({
  organizationId: recordIdSchema,
  expenseId: recordIdSchema,
  decision: z.enum(["approved", "rejected", "reimbursed"]),
});

export const deleteExpenseSchema = z.object({
  organizationId: recordIdSchema,
  expenseId: recordIdSchema,
});

export type CreateTimeEntryInput = z.infer<typeof createTimeEntrySchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
