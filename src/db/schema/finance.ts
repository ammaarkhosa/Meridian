import { relations } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { organizations } from "./organizations";
import { projects } from "./projects";
import { tasks } from "./tasks";

export const timeEntryStatusEnum = pgEnum("time_entry_status", [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "invoiced",
]);

export const expenseStatusEnum = pgEnum("expense_status", [
  "draft",
  "submitted",
  "approved",
  "rejected",
  "reimbursed",
]);

export const expenseCategoryEnum = pgEnum("expense_category", [
  "software",
  "travel",
  "contractors",
  "equipment",
  "materials",
  "hosting",
  "other",
]);

export type TimeEntryStatus = (typeof timeEntryStatusEnum.enumValues)[number];
export type ExpenseStatus = (typeof expenseStatusEnum.enumValues)[number];
export type ExpenseCategory = (typeof expenseCategoryEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const timeEntries = pgTable(
  "time_entries",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => tasks.id, { onDelete: "set null" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    entryDate: date("entry_date").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    description: text("description").notNull(),
    billable: boolean("billable").default(true).notNull(),
    /** Snapshotted billable rate in cents/hr so history stays immutable if rates change. */
    hourlyRateCents: integer("hourly_rate_cents").default(0).notNull(),
    currency: text("currency").default("USD").notNull(),
    status: timeEntryStatusEnum("status").default("submitted").notNull(),
    approvedById: text("approved_by_id").references(() => user.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("time_entries_org_date_idx").on(table.organizationId, table.entryDate),
    index("time_entries_project_date_idx").on(table.projectId, table.entryDate),
    index("time_entries_user_date_idx").on(table.userId, table.entryDate),
    index("time_entries_task_idx").on(table.taskId),
  ],
);

export const expenses = pgTable(
  "expenses",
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
    expenseDate: date("expense_date").notNull(),
    category: expenseCategoryEnum("category").default("other").notNull(),
    vendor: text("vendor"),
    description: text("description").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").default("USD").notNull(),
    billable: boolean("billable").default(true).notNull(),
    status: expenseStatusEnum("status").default("submitted").notNull(),
    receiptReference: text("receipt_reference"),
    approvedById: text("approved_by_id").references(() => user.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index("expenses_org_date_idx").on(table.organizationId, table.expenseDate),
    index("expenses_project_date_idx").on(table.projectId, table.expenseDate),
    index("expenses_user_idx").on(table.userId),
  ],
);

export const timeEntriesRelations = relations(timeEntries, ({ one }) => ({
  organization: one(organizations, {
    fields: [timeEntries.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [timeEntries.projectId], references: [projects.id] }),
  task: one(tasks, { fields: [timeEntries.taskId], references: [tasks.id] }),
  user: one(user, { fields: [timeEntries.userId], references: [user.id] }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  organization: one(organizations, {
    fields: [expenses.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [expenses.projectId], references: [projects.id] }),
  user: one(user, { fields: [expenses.userId], references: [user.id] }),
}));
