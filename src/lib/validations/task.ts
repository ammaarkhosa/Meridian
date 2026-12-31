import { z } from "zod";

import { optionalCalendarDate, optionalRecordId, recordIdSchema, textValue } from "./common";

export const TASK_STATUS_VALUES = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
  "canceled",
] as const;

export const BOARD_COLUMNS = ["backlog", "todo", "in_progress", "in_review", "done"] as const;

export const TASK_PRIORITY_VALUES = ["urgent", "high", "medium", "low", "none"] as const;

export const MILESTONE_STATUS_VALUES = ["planned", "in_progress", "completed", "missed"] as const;

export const TASK_STATUS_META: Record<
  (typeof TASK_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  backlog: { label: "Backlog", dotClass: "bg-muted-foreground/50" },
  todo: { label: "To do", dotClass: "bg-foreground/60" },
  in_progress: { label: "In progress", dotClass: "bg-info" },
  in_review: { label: "In review", dotClass: "bg-warning" },
  done: { label: "Done", dotClass: "bg-success" },
  canceled: { label: "Canceled", dotClass: "bg-muted-foreground/30" },
};

export const TASK_PRIORITY_META: Record<
  (typeof TASK_PRIORITY_VALUES)[number],
  { label: string; rank: number }
> = {
  urgent: { label: "Urgent", rank: 4 },
  high: { label: "High", rank: 3 },
  medium: { label: "Medium", rank: 2 },
  low: { label: "Low", rank: 1 },
  none: { label: "No priority", rank: 0 },
};

export const MILESTONE_STATUS_META: Record<
  (typeof MILESTONE_STATUS_VALUES)[number],
  { label: string; dotClass: string }
> = {
  planned: { label: "Planned", dotClass: "bg-muted-foreground/50" },
  in_progress: { label: "In progress", dotClass: "bg-info" },
  completed: { label: "Completed", dotClass: "bg-success" },
  missed: { label: "Missed", dotClass: "bg-destructive" },
};

export const createTaskSchema = z
  .object({
    organizationId: recordIdSchema,
    projectId: recordIdSchema,
    parentTaskId: optionalRecordId,
    milestoneId: optionalRecordId,
    title: textValue.trim().min(1, "Enter a task title").max(200),
    description: textValue.trim().max(8000).optional().or(z.literal("")),
    status: z.enum(TASK_STATUS_VALUES).default("todo"),
    priority: z.enum(TASK_PRIORITY_VALUES).default("medium"),
    assigneeId: optionalRecordId,
    startDate: optionalCalendarDate.nullish(),
    dueDate: optionalCalendarDate.nullish(),
    estimatedMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate >= data.startDate;
      }
      return true;
    },
    { path: ["dueDate"], message: "Due date must be on or after the start date" },
  );

export const updateTaskSchema = z
  .object({
    organizationId: recordIdSchema,
    taskId: recordIdSchema,
    milestoneId: optionalRecordId,
    title: textValue.trim().min(1, "Enter a task title").max(200).optional(),
    description: textValue.trim().max(8000).nullable().optional(),
    status: z.enum(TASK_STATUS_VALUES).optional(),
    priority: z.enum(TASK_PRIORITY_VALUES).optional(),
    assigneeId: optionalRecordId,
    startDate: optionalCalendarDate.nullish(),
    dueDate: optionalCalendarDate.nullish(),
    estimatedMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate >= data.startDate;
      }
      return true;
    },
    { path: ["dueDate"], message: "Due date must be on or after the start date" },
  );

export const moveTaskSchema = z.object({
  organizationId: recordIdSchema,
  taskId: recordIdSchema,
  status: z.enum(TASK_STATUS_VALUES),
  position: z.number().int().min(0).max(2_147_483_647).optional(),
});

export const deleteTaskSchema = z.object({
  organizationId: recordIdSchema,
  taskId: recordIdSchema,
});

export const taskDependencySchema = z.object({
  organizationId: recordIdSchema,
  taskId: recordIdSchema,
  dependsOnTaskId: recordIdSchema,
});

export const createMilestoneSchema = z
  .object({
    organizationId: recordIdSchema,
    projectId: recordIdSchema,
    name: textValue.trim().min(2, "Enter a milestone name").max(120),
    description: textValue.trim().max(2000).optional().or(z.literal("")),
    status: z.enum(MILESTONE_STATUS_VALUES).default("planned"),
    startDate: optionalCalendarDate.nullish(),
    dueDate: optionalCalendarDate.nullish(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate >= data.startDate;
      }
      return true;
    },
    { path: ["dueDate"], message: "Due date must be on or after the start date" },
  );

export const updateMilestoneSchema = z
  .object({
    organizationId: recordIdSchema,
    milestoneId: recordIdSchema,
    name: textValue.trim().min(2, "Enter a milestone name").max(120).optional(),
    description: textValue.trim().max(2000).nullable().optional(),
    status: z.enum(MILESTONE_STATUS_VALUES).optional(),
    startDate: optionalCalendarDate.nullish(),
    dueDate: optionalCalendarDate.nullish(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.dueDate) {
        return data.dueDate >= data.startDate;
      }
      return true;
    },
    { path: ["dueDate"], message: "Due date must be on or after the start date" },
  );

export const deleteMilestoneSchema = z.object({
  organizationId: recordIdSchema,
  milestoneId: recordIdSchema,
});

export const TASK_COMMENT_VISIBILITY_VALUES = ["internal", "client_shared"] as const;

export const createTaskCommentSchema = z.object({
  organizationId: recordIdSchema,
  taskId: recordIdSchema,
  body: textValue.trim().min(1, "Enter a comment").max(4000),
  visibility: z.enum(TASK_COMMENT_VISIBILITY_VALUES).default("internal"),
});

export const deleteTaskCommentSchema = z.object({
  organizationId: recordIdSchema,
  commentId: recordIdSchema,
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
export type CreateMilestoneInput = z.infer<typeof createMilestoneSchema>;
export type UpdateMilestoneInput = z.infer<typeof updateMilestoneSchema>;
export type CreateTaskCommentInput = z.infer<typeof createTaskCommentSchema>;
