import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { clients } from "./clients";
import { organizations } from "./organizations";

export const projectStatusEnum = pgEnum("project_status", [
  "planning",
  "active",
  "on_hold",
  "completed",
  "archived",
]);

export const projectHealthEnum = pgEnum("project_health", ["on_track", "at_risk", "off_track"]);

export const projectPriorityEnum = pgEnum("project_priority", ["low", "medium", "high", "urgent"]);

export const projectBillingModelEnum = pgEnum("project_billing_model", [
  "fixed_fee",
  "time_and_materials",
  "retainer",
  "non_billable",
]);

export const projectMemberRoleEnum = pgEnum("project_member_role", [
  "lead",
  "contributor",
  "reviewer",
  "client_viewer",
]);

export type ProjectStatus = (typeof projectStatusEnum.enumValues)[number];
export type ProjectHealth = (typeof projectHealthEnum.enumValues)[number];
export type ProjectPriority = (typeof projectPriorityEnum.enumValues)[number];
export type ProjectBillingModel = (typeof projectBillingModelEnum.enumValues)[number];
export type ProjectMemberRole = (typeof projectMemberRoleEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    clientId: text("client_id").references(() => clients.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    key: text("key").notNull(),
    description: text("description"),
    status: projectStatusEnum("status").default("planning").notNull(),
    health: projectHealthEnum("health").default("on_track").notNull(),
    priority: projectPriorityEnum("priority").default("medium").notNull(),
    billingModel: projectBillingModelEnum("billing_model").default("time_and_materials").notNull(),
    budgetCents: integer("budget_cents"),
    hourlyRateCents: integer("hourly_rate_cents"),
    currency: text("currency").default("USD").notNull(),
    startDate: date("start_date"),
    targetDate: date("target_date"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    leadId: text("lead_id").references(() => user.id, { onDelete: "set null" }),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("projects_org_key_uidx").on(table.organizationId, table.key),
    index("projects_org_status_idx").on(table.organizationId, table.status),
    index("projects_org_updated_idx").on(table.organizationId, table.updatedAt),
    index("projects_client_id_idx").on(table.clientId),
    index("projects_lead_id_idx").on(table.leadId),
  ],
);

export const projectMembers = pgTable(
  "project_members",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: projectMemberRoleEnum("role").default("contributor").notNull(),
    allocationPercent: integer("allocation_percent"),
    hourlyRateCents: integer("hourly_rate_cents"),
    addedAt: timestamp("added_at", { withTimezone: true }).defaultNow().notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("project_members_project_user_uidx").on(table.projectId, table.userId),
    index("project_members_org_user_idx").on(table.organizationId, table.userId),
    index("project_members_project_idx").on(table.projectId),
  ],
);

export const projectsRelations = relations(projects, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [projects.organizationId],
    references: [organizations.id],
  }),
  client: one(clients, {
    fields: [projects.clientId],
    references: [clients.id],
  }),
  lead: one(user, {
    fields: [projects.leadId],
    references: [user.id],
  }),
  members: many(projectMembers),
}));

export const projectMembersRelations = relations(projectMembers, ({ one }) => ({
  organization: one(organizations, {
    fields: [projectMembers.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [projectMembers.projectId],
    references: [projects.id],
  }),
  user: one(user, {
    fields: [projectMembers.userId],
    references: [user.id],
  }),
}));
