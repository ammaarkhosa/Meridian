import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  clients,
  type ExpenseCategory,
  expenses,
  type ExpenseStatus,
  projectMembers,
  projects,
  tasks,
  timeEntries,
  type TimeEntryStatus,
  user,
} from "@/db/schema";
import { formatDuration, formatMoney } from "@/lib/format";
import { type CreateExpenseInput, type CreateTimeEntryInput } from "@/lib/validations/finance";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { evaluateAutomations } from "./automation.service";
import { requireWorkspaceContextById } from "./organization.service";

export type TimeEntryListItem = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  taskId: string | null;
  taskKey: string | null;
  taskTitle: string | null;
  userId: string;
  userName: string;
  entryDate: string;
  durationMinutes: number;
  description: string;
  billable: boolean;
  hourlyRateCents: number;
  billableAmountCents: number;
  currency: string;
  status: TimeEntryStatus;
  createdAt: Date;
};

export type ExpenseListItem = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  userId: string;
  userName: string;
  expenseDate: string;
  category: ExpenseCategory;
  vendor: string | null;
  description: string;
  amountCents: number;
  currency: string;
  billable: boolean;
  status: ExpenseStatus;
  receiptReference: string | null;
  createdAt: Date;
};

export type ProjectFinancialSummary = {
  projectId: string;
  projectKey: string;
  projectName: string;
  clientName: string | null;
  status: string;
  billingModel: string;
  currency: string;
  budgetCents: number | null;
  totalMinutes: number;
  billableMinutes: number;
  laborValueCents: number;
  billableExpensesCents: number;
  internalExpensesCents: number;
  totalSpendCents: number;
  remainingBudgetCents: number | null;
  burnPercent: number | null;
  pendingApprovalCount: number;
};

export function computeBillableAmountCents(
  durationMinutes: number,
  hourlyRateCents: number,
  billable: boolean,
): number {
  if (!billable || hourlyRateCents <= 0 || durationMinutes <= 0) return 0;
  return Math.round((durationMinutes * hourlyRateCents) / 60);
}

export async function listTimeEntries(
  actorId: string,
  organizationId: string,
  options?: { projectId?: string; limit?: number },
): Promise<TimeEntryListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "time:view",
    "You do not have permission to view workspace time logs.",
  );

  const canViewAll = hasPermission(membership.role, "budget:view");
  const filters = [eq(timeEntries.organizationId, organizationId)];
  if (!canViewAll) {
    filters.push(eq(timeEntries.userId, actorId));
  }
  if (options?.projectId) {
    filters.push(eq(timeEntries.projectId, options.projectId));
  }

  const rows = await db
    .select({
      entry: timeEntries,
      projectKey: projects.key,
      projectName: projects.name,
      taskNumber: tasks.number,
      taskTitle: tasks.title,
      userName: user.name,
    })
    .from(timeEntries)
    .innerJoin(projects, eq(timeEntries.projectId, projects.id))
    .innerJoin(user, eq(timeEntries.userId, user.id))
    .leftJoin(tasks, eq(timeEntries.taskId, tasks.id))
    .where(and(...filters))
    .orderBy(desc(timeEntries.entryDate), desc(timeEntries.createdAt))
    .limit(Math.min(Math.max(options?.limit ?? 150, 1), 500));

  return rows.map((r) => ({
    id: r.entry.id,
    projectId: r.entry.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    taskId: r.entry.taskId,
    taskKey: r.taskNumber !== null ? `${r.projectKey}-${r.taskNumber}` : null,
    taskTitle: r.taskTitle,
    userId: r.entry.userId,
    userName: r.userName,
    entryDate: r.entry.entryDate,
    durationMinutes: r.entry.durationMinutes,
    description: r.entry.description,
    billable: r.entry.billable,
    hourlyRateCents: canViewAll ? r.entry.hourlyRateCents : 0,
    billableAmountCents: canViewAll
      ? computeBillableAmountCents(
          r.entry.durationMinutes,
          r.entry.hourlyRateCents,
          r.entry.billable,
        )
      : 0,
    currency: r.entry.currency,
    status: r.entry.status,
    createdAt: r.entry.createdAt,
  }));
}

export async function createTimeEntry(
  actorId: string,
  input: CreateTimeEntryInput,
): Promise<typeof timeEntries.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(membership.role, "time:log", "You do not have permission to log time.");

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Selected project was not found.");
  }

  const taskId = input.taskId || null;
  if (taskId) {
    const [task] = await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.id, taskId), eq(tasks.projectId, project.id)))
      .limit(1);
    if (!task) {
      throw new AppError("NOT_FOUND", "Selected task does not belong to that project.");
    }
  }

  // Snapshot effective hourly rate: explicit override (for managers/admins) -> project member override -> project default -> 0
  const [pm] = await db
    .select({ hourlyRateCents: projectMembers.hourlyRateCents })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, project.id), eq(projectMembers.userId, actorId)))
    .limit(1);

  const canOverrideRate = hasPermission(membership.role, "approval:decide");
  const resolvedRateCents = !input.billable
    ? 0
    : canOverrideRate && input.hourlyRateCents !== undefined && input.hourlyRateCents !== null
      ? input.hourlyRateCents
      : (pm?.hourlyRateCents ?? project.hourlyRateCents ?? 0);

  return db.transaction(async (tx) => {
    const id = createId("tim");
    const [created] = await tx
      .insert(timeEntries)
      .values({
        id,
        organizationId: input.organizationId,
        projectId: project.id,
        taskId,
        userId: actorId,
        entryDate: input.entryDate,
        durationMinutes: input.durationMinutes,
        description: input.description,
        billable: input.billable,
        hourlyRateCents: resolvedRateCents,
        currency: project.currency,
        status: "submitted",
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "time_entry",
        entityId: id,
        action: "time_entry.logged",
        summary: `Logged ${formatDuration(created.durationMinutes)} on ${project.key}`,
        metadata: {
          projectId: project.id,
          projectKey: project.key,
          durationMinutes: created.durationMinutes,
          billable: created.billable,
        },
      },
      tx,
    );

    return created;
  });
}

export async function reviewTimeEntry(
  actorId: string,
  organizationId: string,
  entryId: string,
  decision: "approved" | "rejected",
): Promise<typeof timeEntries.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "approval:decide",
    "Only Owners, Admins, and Managers can approve or reject time entries.",
  );

  const [existing] = await db
    .select({ entry: timeEntries, projectKey: projects.key })
    .from(timeEntries)
    .innerJoin(projects, eq(timeEntries.projectId, projects.id))
    .where(and(eq(timeEntries.id, entryId), eq(timeEntries.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Time entry not found.");
  }
  if (existing.entry.status === "invoiced") {
    throw new AppError("CONFLICT", "Invoiced time entries cannot be modified.");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(timeEntries)
      .set({
        status: decision,
        approvedById: actorId,
        approvedAt: new Date(),
      })
      .where(
        and(eq(timeEntries.id, existing.entry.id), eq(timeEntries.organizationId, organizationId)),
      )
      .returning();

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "time_entry",
        entityId: updated.id,
        action: decision === "approved" ? "time_entry.approved" : "time_entry.rejected",
        summary: `${decision === "approved" ? "Approved" : "Rejected"} ${formatDuration(updated.durationMinutes)} on ${existing.projectKey}`,
        metadata: { projectId: updated.projectId, decision },
      },
      tx,
    );

    return updated;
  });
}

export async function deleteTimeEntry(
  actorId: string,
  organizationId: string,
  entryId: string,
): Promise<{ projectId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [existing] = await db
    .select({ entry: timeEntries, projectKey: projects.key })
    .from(timeEntries)
    .innerJoin(projects, eq(timeEntries.projectId, projects.id))
    .where(and(eq(timeEntries.id, entryId), eq(timeEntries.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Time entry not found.");
  }

  const isManager = hasPermission(membership.role, "approval:decide");
  const isOwn = existing.entry.userId === actorId;
  if (!isManager && !isOwn) {
    throw new AppError("FORBIDDEN", "You can only delete your own time entries.");
  }
  if (
    !isManager &&
    (existing.entry.status === "approved" || existing.entry.status === "invoiced")
  ) {
    throw new AppError("CONFLICT", "Approved or invoiced time entries cannot be deleted.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(timeEntries)
      .where(
        and(eq(timeEntries.id, existing.entry.id), eq(timeEntries.organizationId, organizationId)),
      );

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "time_entry",
        entityId: existing.entry.id,
        action: "time_entry.deleted",
        summary: `Deleted ${formatDuration(existing.entry.durationMinutes)} time entry on ${existing.projectKey}`,
        metadata: { projectId: existing.entry.projectId },
      },
      tx,
    );
  });

  return { projectId: existing.entry.projectId };
}

export async function listExpenses(
  actorId: string,
  organizationId: string,
  options?: { projectId?: string; limit?: number },
): Promise<ExpenseListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "expense:log",
    "You do not have permission to view workspace expenses.",
  );

  const canViewAll = hasPermission(membership.role, "budget:view");
  const filters = [eq(expenses.organizationId, organizationId)];
  if (!canViewAll) {
    filters.push(eq(expenses.userId, actorId));
  }
  if (options?.projectId) {
    filters.push(eq(expenses.projectId, options.projectId));
  }

  const rows = await db
    .select({
      expense: expenses,
      projectKey: projects.key,
      projectName: projects.name,
      userName: user.name,
    })
    .from(expenses)
    .innerJoin(projects, eq(expenses.projectId, projects.id))
    .innerJoin(user, eq(expenses.userId, user.id))
    .where(and(...filters))
    .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt))
    .limit(Math.min(Math.max(options?.limit ?? 150, 1), 500));

  return rows.map((r) => ({
    id: r.expense.id,
    projectId: r.expense.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    userId: r.expense.userId,
    userName: r.userName,
    expenseDate: r.expense.expenseDate,
    category: r.expense.category,
    vendor: r.expense.vendor,
    description: r.expense.description,
    amountCents: r.expense.amountCents,
    currency: r.expense.currency,
    billable: r.expense.billable,
    status: r.expense.status,
    receiptReference: r.expense.receiptReference,
    createdAt: r.expense.createdAt,
  }));
}

export async function createExpense(
  actorId: string,
  input: CreateExpenseInput,
): Promise<typeof expenses.$inferSelect> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(
    membership.role,
    "expense:log",
    "You do not have permission to record expenses.",
  );

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Selected project was not found.");
  }

  const created = await db.transaction(async (tx) => {
    const id = createId("exp");
    const [row] = await tx
      .insert(expenses)
      .values({
        id,
        organizationId: input.organizationId,
        projectId: project.id,
        userId: actorId,
        expenseDate: input.expenseDate,
        category: input.category,
        vendor: input.vendor || null,
        description: input.description,
        amountCents: input.amountCents,
        currency: project.currency,
        billable: input.billable,
        status: "submitted",
        receiptReference: input.receiptReference || null,
      })
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "expense",
        entityId: id,
        action: "expense.created",
        summary: `Recorded ${formatMoney(row.amountCents, row.currency)} expense on ${project.key}`,
        metadata: {
          projectId: project.id,
          projectKey: project.key,
          category: row.category,
          amountCents: row.amountCents,
        },
      },
      tx,
    );

    return row;
  });

  await evaluateAutomations({
    type: "expense_logged",
    organizationId: input.organizationId,
    organizationSlug: organization.slug,
    projectId: project.id,
    projectKey: project.key,
    projectName: project.name,
    actorId,
    expenseId: created.id,
    amountCents: created.amountCents,
    currency: created.currency,
    description: created.description,
  });

  return created;
}

export async function reviewExpense(
  actorId: string,
  organizationId: string,
  expenseId: string,
  decision: "approved" | "rejected" | "reimbursed",
): Promise<typeof expenses.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "approval:decide",
    "Only Owners, Admins, and Managers can review expenses.",
  );

  const [existing] = await db
    .select({ expense: expenses, projectKey: projects.key })
    .from(expenses)
    .innerJoin(projects, eq(expenses.projectId, projects.id))
    .where(and(eq(expenses.id, expenseId), eq(expenses.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Expense not found.");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(expenses)
      .set({
        status: decision,
        approvedById: actorId,
        approvedAt: new Date(),
      })
      .where(and(eq(expenses.id, existing.expense.id), eq(expenses.organizationId, organizationId)))
      .returning();

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "expense",
        entityId: updated.id,
        action:
          decision === "rejected"
            ? "expense.rejected"
            : decision === "reimbursed"
              ? "expense.reimbursed"
              : "expense.approved",
        summary: `Marked ${formatMoney(updated.amountCents, updated.currency)} expense on ${existing.projectKey} as ${decision}`,
        metadata: { projectId: updated.projectId, decision },
      },
      tx,
    );

    return updated;
  });
}

export async function deleteExpense(
  actorId: string,
  organizationId: string,
  expenseId: string,
): Promise<{ projectId: string }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [existing] = await db
    .select({ expense: expenses, projectKey: projects.key })
    .from(expenses)
    .innerJoin(projects, eq(expenses.projectId, projects.id))
    .where(and(eq(expenses.id, expenseId), eq(expenses.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Expense not found.");
  }

  const isManager = hasPermission(membership.role, "approval:decide");
  const isOwn = existing.expense.userId === actorId;
  if (!isManager && !isOwn) {
    throw new AppError("FORBIDDEN", "You can only delete your own expenses.");
  }
  if (
    !isManager &&
    (existing.expense.status === "approved" || existing.expense.status === "reimbursed")
  ) {
    throw new AppError("CONFLICT", "Approved or reimbursed expenses cannot be deleted.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(expenses)
      .where(
        and(eq(expenses.id, existing.expense.id), eq(expenses.organizationId, organizationId)),
      );

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "expense",
        entityId: existing.expense.id,
        action: "expense.deleted",
        summary: `Deleted ${formatMoney(existing.expense.amountCents, existing.expense.currency)} expense on ${existing.projectKey}`,
        metadata: { projectId: existing.expense.projectId },
      },
      tx,
    );
  });

  return { projectId: existing.expense.projectId };
}

export async function listProjectFinancialSummaries(
  actorId: string,
  organizationId: string,
  options?: { projectId?: string },
): Promise<ProjectFinancialSummary[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "budget:view");

  const projectFilters = [eq(projects.organizationId, organizationId)];
  if (options?.projectId) {
    projectFilters.push(eq(projects.id, options.projectId));
  } else {
    projectFilters.push(ne(projects.status, "archived"));
  }

  const [projectRows, timeRows, expenseRows] = await Promise.all([
    db
      .select({
        project: projects,
        clientName: clients.name,
      })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(...projectFilters))
      .orderBy(desc(projects.updatedAt))
      .limit(200),
    db
      .select({
        projectId: timeEntries.projectId,
        durationMinutes: timeEntries.durationMinutes,
        hourlyRateCents: timeEntries.hourlyRateCents,
        billable: timeEntries.billable,
        status: timeEntries.status,
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.organizationId, organizationId),
          ne(timeEntries.status, "rejected"),
          ...(options?.projectId ? [eq(timeEntries.projectId, options.projectId)] : []),
        ),
      )
      .limit(5000),
    db
      .select({
        projectId: expenses.projectId,
        amountCents: expenses.amountCents,
        billable: expenses.billable,
        status: expenses.status,
      })
      .from(expenses)
      .where(
        and(
          eq(expenses.organizationId, organizationId),
          ne(expenses.status, "rejected"),
          ...(options?.projectId ? [eq(expenses.projectId, options.projectId)] : []),
        ),
      )
      .limit(5000),
  ]);

  const timeByProject = new Map<
    string,
    { totalMin: number; billableMin: number; laborCents: number; pending: number }
  >();
  for (const t of timeRows) {
    const acc = timeByProject.get(t.projectId) ?? {
      totalMin: 0,
      billableMin: 0,
      laborCents: 0,
      pending: 0,
    };
    acc.totalMin += t.durationMinutes;
    if (t.billable) {
      acc.billableMin += t.durationMinutes;
      acc.laborCents += computeBillableAmountCents(t.durationMinutes, t.hourlyRateCents, true);
    }
    if (t.status === "submitted") acc.pending += 1;
    timeByProject.set(t.projectId, acc);
  }

  const expByProject = new Map<
    string,
    { billableCents: number; internalCents: number; pending: number }
  >();
  for (const e of expenseRows) {
    const acc = expByProject.get(e.projectId) ?? {
      billableCents: 0,
      internalCents: 0,
      pending: 0,
    };
    if (e.billable) acc.billableCents += e.amountCents;
    else acc.internalCents += e.amountCents;
    if (e.status === "submitted") acc.pending += 1;
    expByProject.set(e.projectId, acc);
  }

  return projectRows.map(({ project, clientName }) => {
    const t = timeByProject.get(project.id);
    const e = expByProject.get(project.id);
    const laborValueCents = t?.laborCents ?? 0;
    const billableExpensesCents = e?.billableCents ?? 0;
    const internalExpensesCents = e?.internalCents ?? 0;
    const totalSpendCents = laborValueCents + billableExpensesCents;
    const budgetCents = project.budgetCents;
    const remainingBudgetCents = budgetCents !== null ? budgetCents - totalSpendCents : null;
    const burnPercent =
      budgetCents !== null && budgetCents > 0
        ? Math.round((totalSpendCents / budgetCents) * 100)
        : null;

    return {
      projectId: project.id,
      projectKey: project.key,
      projectName: project.name,
      clientName,
      status: project.status,
      billingModel: project.billingModel,
      currency: project.currency,
      budgetCents,
      totalMinutes: t?.totalMin ?? 0,
      billableMinutes: t?.billableMin ?? 0,
      laborValueCents,
      billableExpensesCents,
      internalExpensesCents,
      totalSpendCents,
      remainingBudgetCents,
      burnPercent,
      pendingApprovalCount: (t?.pending ?? 0) + (e?.pending ?? 0),
    };
  });
}
