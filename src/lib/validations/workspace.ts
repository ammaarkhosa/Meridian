import { z } from "zod";

import { recordIdSchema, textValue } from "./common";

import { emailSchema } from "./auth";

export const WORKSPACE_ROLE_VALUES = ["owner", "admin", "manager", "member", "client"] as const;

export const CURRENCY_OPTIONS = [
  { code: "USD", label: "USD — US Dollar ($)" },
  { code: "EUR", label: "EUR — Euro (€)" },
  { code: "GBP", label: "GBP — British Pound (£)" },
  { code: "CAD", label: "CAD — Canadian Dollar ($)" },
  { code: "AUD", label: "AUD — Australian Dollar ($)" },
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "SGD", label: "SGD — Singapore Dollar ($)" },
  { code: "PKR", label: "PKR — Pakistani Rupee" },
] as const;

export const INDUSTRY_OPTIONS = [
  "Management Consultancy",
  "Digital & Creative Agency",
  "Software & Product Studio",
  "Architecture & Engineering",
  "Financial & Advisory",
  "Operations & Delivery",
  "Other",
] as const;

export const TIMEZONE_OPTIONS = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
] as const;

const RESERVED_SLUGS = new Set([
  "api",
  "app",
  "auth",
  "admin",
  "invite",
  "login",
  "logout",
  "onboarding",
  "settings",
  "sign-in",
  "sign-up",
  "signup",
  "signin",
  "w",
  "new",
]);

export function slugifyWorkspaceName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export const workspaceSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must be at least 2 characters")
  .max(48, "Slug must be at most 48 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens")
  .refine((slug) => !RESERVED_SLUGS.has(slug), "This workspace URL is reserved");

export const createOrganizationSchema = z.object({
  name: textValue.trim().min(2, "Enter a workspace name (at least 2 characters)").max(80),
  slug: workspaceSlugSchema,
  industry: textValue.trim().max(64).optional().or(z.literal("")),
  timezone: textValue.trim().min(2).max(64).default("UTC"),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code")
    .default("USD"),
});

export const updateOrganizationSchema = z.object({
  organizationId: recordIdSchema,
  name: textValue.trim().min(2, "Enter a workspace name").max(80),
  slug: workspaceSlugSchema,
  industry: textValue.trim().max(64).optional().or(z.literal("")),
  timezone: textValue.trim().min(2).max(64),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code"),
});

export const inviteMemberSchema = z.object({
  organizationId: recordIdSchema,
  email: emailSchema,
  role: z.enum(WORKSPACE_ROLE_VALUES),
});

export const updateMemberRoleSchema = z.object({
  organizationId: recordIdSchema,
  memberId: recordIdSchema,
  role: z.enum(WORKSPACE_ROLE_VALUES),
});

export const updateMemberTitleSchema = z.object({
  organizationId: recordIdSchema,
  memberId: recordIdSchema,
  title: textValue.trim().max(80),
});

export const removeMemberSchema = z.object({
  organizationId: recordIdSchema,
  memberId: recordIdSchema,
});

export const revokeInvitationSchema = z.object({
  organizationId: recordIdSchema,
  invitationId: recordIdSchema,
});

export const updateProfileSchema = z.object({
  name: textValue.trim().min(2, "Enter your full name").max(80),
  jobTitle: textValue.trim().max(80).optional().or(z.literal("")),
  bio: textValue.trim().max(280).optional().or(z.literal("")),
  timezone: textValue.trim().min(2).max(64).default("UTC"),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
