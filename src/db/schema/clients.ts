import { relations } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { user } from "./auth";
import { organizations } from "./organizations";

export const clientStatusEnum = pgEnum("client_status", ["lead", "active", "paused", "archived"]);

export const clientPipelineStageEnum = pgEnum("client_pipeline_stage", [
  "lead",
  "qualified",
  "proposal",
  "negotiation",
  "won",
  "lost",
]);

export type ClientStatus = (typeof clientStatusEnum.enumValues)[number];
export type ClientPipelineStage = (typeof clientPipelineStageEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const clients = pgTable(
  "clients",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    code: text("code").notNull(),
    industry: text("industry"),
    website: text("website"),
    primaryContactName: text("primary_contact_name"),
    primaryContactEmail: text("primary_contact_email"),
    primaryContactPhone: text("primary_contact_phone"),
    billingEmail: text("billing_email"),
    currency: text("currency"),
    status: clientStatusEnum("status").default("active").notNull(),
    pipelineStage: clientPipelineStageEnum("pipeline_stage").default("won").notNull(),
    dealValueCents: integer("deal_value_cents"),
    notes: text("notes"),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("clients_org_code_uidx").on(table.organizationId, table.code),
    index("clients_org_status_idx").on(table.organizationId, table.status),
    index("clients_org_stage_idx").on(table.organizationId, table.pipelineStage),
  ],
);

export const clientsRelations = relations(clients, ({ one }) => ({
  organization: one(organizations, {
    fields: [clients.organizationId],
    references: [organizations.id],
  }),
  createdBy: one(user, {
    fields: [clients.createdById],
    references: [user.id],
  }),
}));
