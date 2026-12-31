import { z } from "zod";

import { recordIdSchema, textValue, websiteSchema } from "./common";

export const CLIENT_STATUS_VALUES = ["lead", "active", "paused", "archived"] as const;

export const CLIENT_PIPELINE_STAGE_VALUES = [
  "lead",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
] as const;

export const CLIENT_PIPELINE_STAGE_META: Record<
  (typeof CLIENT_PIPELINE_STAGE_VALUES)[number],
  { label: string; dotClass: string }
> = {
  lead: { label: "Lead", dotClass: "bg-muted-foreground/60" },
  qualified: { label: "Qualified", dotClass: "bg-info" },
  proposal: { label: "Proposal", dotClass: "bg-brand" },
  negotiation: { label: "Negotiation", dotClass: "bg-warning" },
  won: { label: "Won", dotClass: "bg-success" },
  lost: { label: "Lost", dotClass: "bg-destructive" },
};

export const CLIENT_STATUS_META: Record<
  (typeof CLIENT_STATUS_VALUES)[number],
  { label: string; tone: "success" | "info" | "warning" | "muted" }
> = {
  active: { label: "Active", tone: "success" },
  lead: { label: "Prospect", tone: "info" },
  paused: { label: "Paused", tone: "warning" },
  archived: { label: "Archived", tone: "muted" },
};

export function generateClientCode(name: string): string {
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

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address")
  .optional()
  .or(z.literal(""));

const optionalUrl = websiteSchema.or(z.literal("")).optional();

export const clientCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Code must be 2–10 characters")
  .max(10, "Code must be 2–10 characters")
  .regex(/^[A-Z0-9]+$/, "Use uppercase letters and numbers only");

export const createClientSchema = z.object({
  organizationId: recordIdSchema,
  name: textValue.trim().min(2, "Enter a client name").max(100),
  code: clientCodeSchema,
  industry: textValue.trim().max(64).optional().or(z.literal("")),
  website: optionalUrl,
  primaryContactName: textValue.trim().max(80).optional().or(z.literal("")),
  primaryContactEmail: optionalEmail,
  primaryContactPhone: textValue.trim().max(40).optional().or(z.literal("")),
  billingEmail: optionalEmail,
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{3}$/.test(v), "Use a 3-letter currency code")
    .optional()
    .or(z.literal("")),
  status: z.enum(CLIENT_STATUS_VALUES).default("active"),
  pipelineStage: z.enum(CLIENT_PIPELINE_STAGE_VALUES).optional(),
  dealValueCents: z.number().int().min(0).max(1_000_000_000).optional().nullable(),
  notes: textValue.trim().max(2000).optional().or(z.literal("")),
});

export const updateClientSchema = createClientSchema.extend({
  clientId: recordIdSchema,
});

export const updateClientPipelineSchema = z.object({
  organizationId: recordIdSchema,
  clientId: recordIdSchema,
  pipelineStage: z.enum(CLIENT_PIPELINE_STAGE_VALUES),
  dealValueCents: z.number().int().min(0).max(1_000_000_000).optional().nullable(),
});

export const archiveClientSchema = z.object({
  organizationId: recordIdSchema,
  clientId: recordIdSchema,
});

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;
export type UpdateClientPipelineInput = z.infer<typeof updateClientPipelineSchema>;
