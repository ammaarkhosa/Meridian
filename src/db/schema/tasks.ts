import { relations } from "drizzle-orm";
import {
  type AnyPgColumn,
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

export const taskStatusEnum = pgEnum("task_status", [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "canceled",
]);

export const taskPriorityEnum = pgEnum("task_priority", [
  "urgent",
  "high",
  "medium",
  "low",
  "none",
]);

export const milestoneStatusEnum = pgEnum("milestone_status", [
  "planned",
  "in_progress",
  "completed",
  "missed",
]);

export const taskCommentVisibilityEnum = pgEnum("task_comment_visibility", [
  "internal",
  "client_shared",
]);

export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type TaskPriority = (typeof taskPriorityEnum.enumValues)[number];
export type MilestoneStatus = (typeof milestoneStatusEnum.enumValues)[number];
export type TaskCommentVisibility = (typeof taskCommentVisibilityEnum.enumValues)[number];

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};

export const milestones = pgTable(
  "milestones",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    status: milestoneStatusEnum("status").default("planned").notNull(),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    position: integer("position").default(0).notNull(),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (table) => [
    index("milestones_project_pos_idx").on(table.projectId, table.position),
    index("milestones_org_project_idx").on(table.organizationId, table.projectId),
    index("milestones_org_due_date_idx").on(table.organizationId, table.dueDate),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: text("milestone_id").references(() => milestones.id, { onDelete: "set null" }),
    parentTaskId: text("parent_task_id").references((): AnyPgColumn => tasks.id, {
      onDelete: "cascade",
    }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatusEnum("status").default("todo").notNull(),
    priority: taskPriorityEnum("priority").default("medium").notNull(),
    assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
    reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
    startDate: date("start_date"),
    dueDate: date("due_date"),
    estimatedMinutes: integer("estimated_minutes"),
    position: integer("position").default(0).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("tasks_project_number_uidx").on(table.projectId, table.number),
    index("tasks_project_status_pos_idx").on(table.projectId, table.status, table.position),
    index("tasks_org_assignee_status_idx").on(table.organizationId, table.assigneeId, table.status),
    index("tasks_org_updated_idx").on(table.organizationId, table.updatedAt),
    index("tasks_org_due_date_idx").on(table.organizationId, table.dueDate),
    index("tasks_parent_id_idx").on(table.parentTaskId),
    index("tasks_milestone_id_idx").on(table.milestoneId),
  ],
);

export const taskDependencies = pgTable(
  "task_dependencies",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** The task that is blocked / waiting. */
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    /** The prerequisite task that must finish first. */
    dependsOnTaskId: text("depends_on_task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    createdById: text("created_by_id").references(() => user.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("task_deps_pair_uidx").on(table.taskId, table.dependsOnTaskId),
    index("task_deps_org_project_idx").on(table.organizationId, table.projectId),
    index("task_deps_task_idx").on(table.taskId),
    index("task_deps_depends_on_idx").on(table.dependsOnTaskId),
  ],
);

export const taskComments = pgTable(
  "task_comments",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    visibility: taskCommentVisibilityEnum("visibility").default("internal").notNull(),
    ...timestamps,
  },
  (table) => [
    index("task_comments_task_created_idx").on(table.taskId, table.createdAt),
    index("task_comments_org_idx").on(table.organizationId),
  ],
);

export const milestonesRelations = relations(milestones, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [milestones.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [milestones.projectId], references: [projects.id] }),
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [tasks.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, { fields: [tasks.projectId], references: [projects.id] }),
  milestone: one(milestones, { fields: [tasks.milestoneId], references: [milestones.id] }),
  parent: one(tasks, {
    fields: [tasks.parentTaskId],
    references: [tasks.id],
    relationName: "subtasks",
  }),
  subtasks: many(tasks, { relationName: "subtasks" }),
  assignee: one(user, {
    fields: [tasks.assigneeId],
    references: [user.id],
    relationName: "taskAssignee",
  }),
  reporter: one(user, {
    fields: [tasks.reporterId],
    references: [user.id],
    relationName: "taskReporter",
  }),
}));

export const taskDependenciesRelations = relations(taskDependencies, ({ one }) => ({
  task: one(tasks, {
    fields: [taskDependencies.taskId],
    references: [tasks.id],
    relationName: "blockedTask",
  }),
  dependsOn: one(tasks, {
    fields: [taskDependencies.dependsOnTaskId],
    references: [tasks.id],
    relationName: "blockingTask",
  }),
}));

export const taskCommentsRelations = relations(taskComments, ({ one }) => ({
  organization: one(organizations, {
    fields: [taskComments.organizationId],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [taskComments.projectId],
    references: [projects.id],
  }),
  task: one(tasks, {
    fields: [taskComments.taskId],
    references: [tasks.id],
  }),
  author: one(user, {
    fields: [taskComments.authorId],
    references: [user.id],
  }),
}));
