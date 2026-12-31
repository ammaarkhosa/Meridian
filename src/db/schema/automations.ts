import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { organizations } from "./organizations";
import { projects } from "./projects";

export const automationTriggerTypeEnum = pgEnum("automation_trigger_type", [
  "task_status_changed",
  "task_created",
  "approval_decided",
  "expense_logged",
]);

export const automationActionTypeEnum = pgEnum("automation_action_type", [
  "notify_user",
  "assign_task",
  "create_approval",
  "update_project_health",
]);

export const automationRunStatusEnum = pgEnum("automation_run_status", [
  "succeeded",
  "failed",
  "skipped",
]);

export const insightScopeEnum = pgEnum("insight_scope", ["workspace", "project"]);

export const insightProviderEnum = pgEnum("insight_provider", ["openai", "heuristic"]);

export type AutomationTriggerType = (typeof automationTriggerTypeEnum.enumValues)[number];
export type AutomationActionType = (typeof automationActionTypeEnum.enumValues)[number];
export type AutomationRunStatus = (typeof automationRunStatusEnum.enumValues)[number];
export type InsightScope = (typeof insightScopeEnum.enumValues)[number];
export type InsightProvider = (typeof insightProviderEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const automationRules = pgTable(
  "automation_rules",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    enabled: boolean("enabled").default(true).notNull(),
    triggerType: automationTriggerTypeEnum("trigger_type").notNull(),
    triggerConfig: jsonb("trigger_config").$type<Record<string, unknown>>().default({}).notNull(),
    actionType: automationActionTypeEnum("action_type").notNull(),
    actionConfig: jsonb("action_config").$type<Record<string, unknown>>().default({}).notNull(),
    runCount: integer("run_count").default(0).notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    index("automation_rules_org_trigger_idx").on(
      table.organizationId,
      table.triggerType,
      table.enabled,
    ),
    index("automation_rules_project_idx").on(table.projectId),
  ],
);

export const automationRuns = pgTable(
  "automation_runs",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    ruleId: text("rule_id")
      .notNull()
      .references(() => automationRules.id, { onDelete: "cascade" }),
    triggerEvent: text("trigger_event").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    status: automationRunStatusEnum("status").notNull(),
    summary: text("summary").notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("automation_runs_org_created_idx").on(table.organizationId, table.createdAt),
    index("automation_runs_rule_idx").on(table.ruleId),
  ],
);

export const aiInsights = pgTable(
  "ai_insights",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    scope: insightScopeEnum("scope").notNull(),
    provider: insightProviderEnum("provider").notNull(),
    model: text("model").notNull(),
    headline: text("headline").notNull(),
    summary: text("summary").notNull(),
    highlights: jsonb("highlights").$type<string[]>().default([]).notNull(),
    risks: jsonb("risks").$type<string[]>().default([]).notNull(),
    recommendations: jsonb("recommendations").$type<string[]>().default([]).notNull(),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("ai_insights_org_created_idx").on(table.organizationId, table.createdAt),
    index("ai_insights_project_idx").on(table.projectId),
  ],
);

export const automationRulesRelations = relations(automationRules, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [automationRules.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [automationRules.projectId],
    references: [projects.id],
  }),
  createdBy: one(user, {
    fields: [automationRules.createdById],
    references: [user.id],
  }),
  runs: many(automationRuns),
}));

export const automationRunsRelations = relations(automationRuns, ({ one }) => ({
  organization: one(organizations, {
    fields: [automationRuns.organizationId],
    references: [organizations.id],
  }),
  rule: one(automationRules, {
    fields: [automationRuns.ruleId],
    references: [automationRules.id],
  }),
}));

export const aiInsightsRelations = relations(aiInsights, ({ one }) => ({
  organization: one(organizations, {
    fields: [aiInsights.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [aiInsights.projectId],
    references: [projects.id],
  }),
  createdBy: one(user, {
    fields: [aiInsights.createdById],
    references: [user.id],
  }),
}));
