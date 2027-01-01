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
import { organizations } from "./organizations";
import { projects } from "./projects";
import { milestones } from "./tasks";

export const documentStatusEnum = pgEnum("document_status", [
  "draft",
  "in_review",
  "approved",
  "archived",
]);

export const documentVisibilityEnum = pgEnum("document_visibility", ["internal", "client_shared"]);

export const approvalStatusEnum = pgEnum("approval_status", [
  "pending",
  "approved",
  "changes_requested",
  "rejected",
  "canceled",
]);

export const approvalEntityTypeEnum = pgEnum("approval_entity_type", [
  "document",
  "milestone",
  "deliverable",
  "budget_change",
]);

export const notificationTypeEnum = pgEnum("notification_type", [
  "approval_requested",
  "approval_decided",
  "document_updated",
  "task_assigned",
  "member_joined",
  "system",
]);

export type DocumentStatus = (typeof documentStatusEnum.enumValues)[number];
export type DocumentVisibility = (typeof documentVisibilityEnum.enumValues)[number];
export type ApprovalStatus = (typeof approvalStatusEnum.enumValues)[number];
export type ApprovalEntityType = (typeof approvalEntityTypeEnum.enumValues)[number];
export type NotificationType = (typeof notificationTypeEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const documents = pgTable(
  "documents",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category").default("General").notNull(),
    status: documentStatusEnum("status").default("draft").notNull(),
    visibility: documentVisibilityEnum("visibility").default("internal").notNull(),
    currentVersionNumber: integer("current_version_number").default(1).notNull(),
    content: text("content").default("").notNull(),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    updatedById: text("updated_by_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    index("documents_org_proj_idx").on(table.organizationId, table.projectId),
    index("documents_org_status_idx").on(table.organizationId, table.status),
    index("documents_org_updated_idx").on(table.organizationId, table.updatedAt),
  ],
);

export const documentVersions = pgTable(
  "document_versions",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    changeSummary: text("change_summary"),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("doc_versions_doc_num_uidx").on(table.documentId, table.versionNumber),
    index("doc_versions_doc_idx").on(table.documentId),
    index("doc_versions_org_idx").on(table.organizationId),
  ],
);

export const approvals = pgTable(
  "approvals",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    documentId: text("document_id").references(() => documents.id, { onDelete: "set null" }),
    milestoneId: text("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    entityType: approvalEntityTypeEnum("entity_type").default("deliverable").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: approvalStatusEnum("status").default("pending").notNull(),
    requestedById: text("requested_by_id").references(() => user.id, { onDelete: "set null" }),
    approverId: text("approver_id").references(() => user.id, { onDelete: "set null" }),
    dueDate: date("due_date"),
    decisionNote: text("decision_note"),
    decidedById: text("decided_by_id").references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("approvals_org_status_idx").on(table.organizationId, table.status),
    index("approvals_org_created_idx").on(table.organizationId, table.createdAt),
    index("approvals_project_idx").on(table.projectId),
    index("approvals_approver_status_idx").on(table.approverId, table.status),
    index("approvals_document_id_idx").on(table.documentId),
    index("approvals_milestone_id_idx").on(table.milestoneId),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    type: notificationTypeEnum("type").default("system").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("notifications_user_org_created_idx").on(
      table.userId,
      table.organizationId,
      table.createdAt,
    ),
  ],
);

export const documentsRelations = relations(documents, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [documents.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [documents.projectId], references: [projects.id] }),
  versions: many(documentVersions),
}));

export const documentVersionsRelations = relations(documentVersions, ({ one }) => ({
  document: one(documents, {
    fields: [documentVersions.documentId],
    references: [documents.id],
  }),
  createdBy: one(user, { fields: [documentVersions.createdById], references: [user.id] }),
}));

export const approvalsRelations = relations(approvals, ({ one }) => ({
  organization: one(organizations, {
    fields: [approvals.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [approvals.projectId], references: [projects.id] }),
  document: one(documents, { fields: [approvals.documentId], references: [documents.id] }),
  milestone: one(milestones, { fields: [approvals.milestoneId], references: [milestones.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  organization: one(organizations, {
    fields: [notifications.organizationId],
    references: [organizations.id],
  }),
  recipient: one(user, { fields: [notifications.userId], references: [user.id] }),
}));
