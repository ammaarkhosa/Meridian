import { z } from "zod";

import { optionalCalendarDate, optionalRecordId, recordIdSchema, textValue } from "./common";

export const DOCUMENT_STATUS_VALUES = ["draft", "in_review", "approved", "archived"] as const;
export const DOCUMENT_VISIBILITY_VALUES = ["internal", "client_shared"] as const;
export const DOCUMENT_CATEGORIES = [
  "General",
  "Proposal",
  "Scope & SOW",
  "Architecture",
  "Deliverable",
  "Meeting Notes",
  "SOP & Playbook",
] as const;

export const APPROVAL_STATUS_VALUES = [
  "pending",
  "approved",
  "changes_requested",
  "rejected",
  "canceled",
] as const;

export const APPROVAL_ENTITY_TYPE_VALUES = [
  "document",
  "milestone",
  "deliverable",
  "budget_change",
] as const;

export const DOCUMENT_STATUS_META: Record<
  (typeof DOCUMENT_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  draft: { label: "Draft", dotClass: "bg-muted-foreground/50" },
  in_review: { label: "In review", dotClass: "bg-warning" },
  approved: { label: "Approved", dotClass: "bg-success" },
  archived: { label: "Archived", dotClass: "bg-muted-foreground/30" },
};

export const APPROVAL_STATUS_META: Record<
  (typeof APPROVAL_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  pending: { label: "Pending review", dotClass: "bg-warning" },
  approved: { label: "Approved", dotClass: "bg-success" },
  changes_requested: { label: "Changes requested", dotClass: "bg-info" },
  rejected: { label: "Rejected", dotClass: "bg-destructive" },
  canceled: { label: "Canceled", dotClass: "bg-muted-foreground/40" },
};

export const APPROVAL_ENTITY_META: Record<
  (typeof APPROVAL_ENTITY_TYPE_VALUES)[number],
  { label: string }
> = {
  document: { label: "Document" },
  milestone: { label: "Milestone" },
  deliverable: { label: "Deliverable" },
  budget_change: { label: "Budget change" },
};

export const createDocumentSchema = z.object({
  organizationId: recordIdSchema,
  projectId: optionalRecordId,
  title: textValue.trim().min(2, "Enter a document title").max(160),
  category: textValue.trim().min(1).max(48).default("General"),
  status: z.enum(DOCUMENT_STATUS_VALUES).default("draft"),
  visibility: z.enum(DOCUMENT_VISIBILITY_VALUES).default("internal"),
  content: textValue.max(100_000).default(""),
  changeSummary: textValue.trim().max(240).optional().or(z.literal("")),
});

export const updateDocumentSchema = z.object({
  organizationId: recordIdSchema,
  documentId: recordIdSchema,
  title: textValue.trim().min(2, "Enter a document title").max(160),
  category: textValue.trim().min(1).max(48),
  status: z.enum(DOCUMENT_STATUS_VALUES),
  visibility: z.enum(DOCUMENT_VISIBILITY_VALUES),
  content: textValue.max(100_000),
  changeSummary: textValue.trim().max(240).optional().or(z.literal("")),
});

export const restoreDocumentVersionSchema = z.object({
  organizationId: recordIdSchema,
  documentId: recordIdSchema,
  versionId: recordIdSchema,
});

export const deleteDocumentSchema = z.object({
  organizationId: recordIdSchema,
  documentId: recordIdSchema,
});

export const createApprovalSchema = z.object({
  organizationId: recordIdSchema,
  projectId: recordIdSchema,
  documentId: optionalRecordId,
  milestoneId: optionalRecordId,
  entityType: z.enum(APPROVAL_ENTITY_TYPE_VALUES).default("deliverable"),
  title: textValue.trim().min(2, "Enter an approval title").max(180),
  description: textValue.trim().max(3000).optional().or(z.literal("")),
  approverId: recordIdSchema,
  dueDate: optionalCalendarDate.nullish(),
});

export const decideApprovalSchema = z.object({
  organizationId: recordIdSchema,
  approvalId: recordIdSchema,
  decision: z.enum(["approved", "changes_requested", "rejected"]),
  decisionNote: textValue.trim().max(2000).optional().or(z.literal("")),
});

export const cancelApprovalSchema = z.object({
  organizationId: recordIdSchema,
  approvalId: recordIdSchema,
});

export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;
export type CreateApprovalInput = z.infer<typeof createApprovalSchema>;
export type DecideApprovalInput = z.infer<typeof decideApprovalSchema>;
