import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  approvals,
  automationRules,
  clients,
  expenses,
  organizationMembers,
  type ProjectHealth,
  projects,
  type ProjectStatus,
  tasks,
  type TaskStatus,
  timeEntries,
  user,
} from "@/db/schema";
import { assertPermission } from "@/server/lib/permissions";

import { requireWorkspaceContextById } from "./organization.service";

export type DailyVelocityPoint = {
  date: string;
  label: string;
  completedCount: number;
};

export type ProjectAnalyticsRow = {
  projectId: string;
  projectKey: string;
  projectName: string;
  clientName: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  currency: string;
  totalTasks: number;
  doneTasks: number;
  overdueTasks: number;
  completionPercent: number;
  loggedMinutes: number;
  billableMinutes: number;
  budgetCents: number | null;
  spendCents: number;
  burnPercent: number | null;
};

export type MemberWorkloadRow = {
  userId: string;
  name: string;
  role: string;
  openTasks: number;
  completedTasks: number;
  totalMinutes: number;
  billableMinutes: number;
  billableSharePercent: number;
};

export type ReadinessCheck = {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
};

export type WorkspaceAnalytics = {
  currency: string;
  generatedAt: Date;
  kpis: {
    totalTasks: number;
    completedTasks: number;
    completedLast30Days: number;
    overdueTasks: number;
    completionRatePercent: number;
    totalMinutes: number;
    billableMinutes: number;
    billableUtilizationPercent: number;
    billableValueCents: number;
    totalBudgetCents: number;
    totalSpendCents: number;
    portfolioBurnPercent: number | null;
    atRiskProjectsCount: number;
    pendingApprovalsCount: number;
    approvedApprovalsCount: number;
    avgApprovalTurnaroundHours: number | null;
  };
  statusDistribution: Array<{ status: TaskStatus; count: number }>;
  dailyVelocity: DailyVelocityPoint[];
  projects: ProjectAnalyticsRow[];
  teamWorkload: MemberWorkloadRow[];
  readiness: {
    score: number;
    checks: ReadinessCheck[];
  };
};

function computeLaborCents(minutes: number, hourlyRateCents: number, billable: boolean): number {
  if (!billable || minutes <= 0 || hourlyRateCents <= 0) return 0;
  return Math.round((minutes / 60) * hourlyRateCents);
}

export async function getWorkspaceAnalytics(
  actorId: string,
  organizationId: string,
): Promise<WorkspaceAnalytics> {
  const { organization, membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "report:view",
    "You do not have permission to view workspace analytics.",
  );

  const [projectRows, taskRows, timeRows, expenseRows, approvalRows, memberRows, activeRulesRows] =
    await Promise.all([
      db
        .select({
          project: projects,
          clientName: clients.name,
        })
        .from(projects)
        .leftJoin(clients, eq(projects.clientId, clients.id))
        .where(and(eq(projects.organizationId, organizationId), ne(projects.status, "archived")))
        .orderBy(desc(projects.updatedAt))
        .limit(200),
      db
        .select({
          id: tasks.id,
          projectId: tasks.projectId,
          status: tasks.status,
          assigneeId: tasks.assigneeId,
          dueDate: tasks.dueDate,
          completedAt: tasks.completedAt,
        })
        .from(tasks)
        .where(eq(tasks.organizationId, organizationId))
        .limit(5000),
      db
        .select({
          projectId: timeEntries.projectId,
          userId: timeEntries.userId,
          durationMinutes: timeEntries.durationMinutes,
          hourlyRateCents: timeEntries.hourlyRateCents,
          billable: timeEntries.billable,
        })
        .from(timeEntries)
        .where(
          and(eq(timeEntries.organizationId, organizationId), ne(timeEntries.status, "rejected")),
        )
        .limit(5000),
      db
        .select({
          projectId: expenses.projectId,
          amountCents: expenses.amountCents,
          billable: expenses.billable,
        })
        .from(expenses)
        .where(and(eq(expenses.organizationId, organizationId), ne(expenses.status, "rejected")))
        .limit(5000),
      db
        .select({
          status: approvals.status,
          createdAt: approvals.createdAt,
          decidedAt: approvals.decidedAt,
        })
        .from(approvals)
        .where(eq(approvals.organizationId, organizationId))
        .limit(1000),
      db
        .select({
          userId: organizationMembers.userId,
          role: organizationMembers.role,
          name: user.name,
        })
        .from(organizationMembers)
        .innerJoin(user, eq(organizationMembers.userId, user.id))
        .where(
          and(
            eq(organizationMembers.organizationId, organizationId),
            eq(organizationMembers.status, "active"),
            ne(organizationMembers.role, "client"),
          ),
        )
        .limit(500),
      db
        .select({ id: automationRules.id })
        .from(automationRules)
        .where(
          and(
            eq(automationRules.organizationId, organizationId),
            eq(automationRules.enabled, true),
          ),
        )
        .limit(100),
    ]);

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // Status distribution & 14-day daily velocity
  const statusCounts = new Map<TaskStatus, number>([
    ["backlog", 0],
    ["todo", 0],
    ["in_progress", 0],
    ["in_review", 0],
    ["done", 0],
    ["canceled", 0],
  ]);

  const velocityMap = new Map<string, number>();
  const velocityDates: Array<{ date: string; label: string }> = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    velocityDates.push({ date: iso, label });
    velocityMap.set(iso, 0);
  }

  const tasksByProject = new Map<string, { total: number; done: number; overdue: number }>();
  const tasksByUser = new Map<string, { open: number; done: number }>();

  let totalNonCanceledTasks = 0;
  let completedTasks = 0;
  let completedLast30Days = 0;
  let overdueTasks = 0;

  for (const t of taskRows) {
    statusCounts.set(t.status, (statusCounts.get(t.status) ?? 0) + 1);

    const isDone = t.status === "done";
    const isCanceled = t.status === "canceled";
    const isOverdue = !isDone && !isCanceled && Boolean(t.dueDate && t.dueDate < todayIso);

    if (!isCanceled) totalNonCanceledTasks += 1;
    if (isDone) {
      completedTasks += 1;
      if (t.completedAt && t.completedAt >= thirtyDaysAgo) {
        completedLast30Days += 1;
      }
      if (t.completedAt) {
        const dayKey = t.completedAt.toISOString().slice(0, 10);
        if (velocityMap.has(dayKey)) {
          velocityMap.set(dayKey, (velocityMap.get(dayKey) ?? 0) + 1);
        }
      }
    }
    if (isOverdue) overdueTasks += 1;

    const pAcc = tasksByProject.get(t.projectId) ?? { total: 0, done: 0, overdue: 0 };
    if (!isCanceled) pAcc.total += 1;
    if (isDone) pAcc.done += 1;
    if (isOverdue) pAcc.overdue += 1;
    tasksByProject.set(t.projectId, pAcc);

    if (t.assigneeId && !isCanceled) {
      const uAcc = tasksByUser.get(t.assigneeId) ?? { open: 0, done: 0 };
      if (isDone) uAcc.done += 1;
      else uAcc.open += 1;
      tasksByUser.set(t.assigneeId, uAcc);
    }
  }

  // Time & Expense rollups
  const timeByProject = new Map<
    string,
    { totalMin: number; billableMin: number; laborCents: number }
  >();
  const timeByUser = new Map<string, { totalMin: number; billableMin: number }>();
  let totalMinutes = 0;
  let billableMinutes = 0;
  let billableLaborCents = 0;

  for (const te of timeRows) {
    totalMinutes += te.durationMinutes;
    const labor = computeLaborCents(te.durationMinutes, te.hourlyRateCents, te.billable);
    if (te.billable) {
      billableMinutes += te.durationMinutes;
      billableLaborCents += labor;
    }

    const pAcc = timeByProject.get(te.projectId) ?? {
      totalMin: 0,
      billableMin: 0,
      laborCents: 0,
    };
    pAcc.totalMin += te.durationMinutes;
    if (te.billable) {
      pAcc.billableMin += te.durationMinutes;
      pAcc.laborCents += labor;
    }
    timeByProject.set(te.projectId, pAcc);

    const uAcc = timeByUser.get(te.userId) ?? { totalMin: 0, billableMin: 0 };
    uAcc.totalMin += te.durationMinutes;
    if (te.billable) uAcc.billableMin += te.durationMinutes;
    timeByUser.set(te.userId, uAcc);
  }

  const billableExpByProject = new Map<string, number>();
  let totalBillableExpCents = 0;
  for (const ex of expenseRows) {
    if (ex.billable) {
      totalBillableExpCents += ex.amountCents;
      billableExpByProject.set(
        ex.projectId,
        (billableExpByProject.get(ex.projectId) ?? 0) + ex.amountCents,
      );
    }
  }

  // Project analytics rows
  let totalBudgetCents = 0;
  let totalBudgetedSpendCents = 0;
  let atRiskProjectsCount = 0;

  const projectAnalytics: ProjectAnalyticsRow[] = projectRows.map(({ project, clientName }) => {
    const tStats = tasksByProject.get(project.id) ?? { total: 0, done: 0, overdue: 0 };
    const tmStats = timeByProject.get(project.id) ?? {
      totalMin: 0,
      billableMin: 0,
      laborCents: 0,
    };
    const expCents = billableExpByProject.get(project.id) ?? 0;
    const spendCents = tmStats.laborCents + expCents;
    const burnPercent =
      project.budgetCents !== null && project.budgetCents > 0
        ? Math.round((spendCents / project.budgetCents) * 100)
        : null;

    if (project.budgetCents !== null && project.budgetCents > 0) {
      totalBudgetCents += project.budgetCents;
      totalBudgetedSpendCents += spendCents;
    }
    if (
      project.health === "at_risk" ||
      project.health === "off_track" ||
      (burnPercent !== null && burnPercent >= 90)
    ) {
      atRiskProjectsCount += 1;
    }

    return {
      projectId: project.id,
      projectKey: project.key,
      projectName: project.name,
      clientName,
      status: project.status,
      health: project.health,
      currency: project.currency,
      totalTasks: tStats.total,
      doneTasks: tStats.done,
      overdueTasks: tStats.overdue,
      completionPercent: tStats.total > 0 ? Math.round((tStats.done / tStats.total) * 100) : 0,
      loggedMinutes: tmStats.totalMin,
      billableMinutes: tmStats.billableMin,
      budgetCents: project.budgetCents,
      spendCents,
      burnPercent,
    };
  });

  // Approvals turnaround
  let pendingApprovalsCount = 0;
  let approvedApprovalsCount = 0;
  let turnaroundTotalMs = 0;
  let turnaroundSamples = 0;

  for (const apr of approvalRows) {
    if (apr.status === "pending") pendingApprovalsCount += 1;
    if (apr.status === "approved") approvedApprovalsCount += 1;
    if (apr.decidedAt) {
      turnaroundTotalMs += Math.max(0, apr.decidedAt.getTime() - apr.createdAt.getTime());
      turnaroundSamples += 1;
    }
  }

  const teamWorkload: MemberWorkloadRow[] = memberRows
    .map((m) => {
      const tk = tasksByUser.get(m.userId) ?? { open: 0, done: 0 };
      const tm = timeByUser.get(m.userId) ?? { totalMin: 0, billableMin: 0 };
      return {
        userId: m.userId,
        name: m.name,
        role: m.role,
        openTasks: tk.open,
        completedTasks: tk.done,
        totalMinutes: tm.totalMin,
        billableMinutes: tm.billableMin,
        billableSharePercent:
          tm.totalMin > 0 ? Math.round((tm.billableMin / tm.totalMin) * 100) : 0,
      };
    })
    .sort((a, b) => b.totalMinutes - a.totalMinutes || b.openTasks - a.openTasks);

  const projectsWithoutLead = projectRows.filter((p) => !p.project.leadId).length;
  const overdueRatio = totalNonCanceledTasks > 0 ? overdueTasks / totalNonCanceledTasks : 0;
  const overBudgetCount = projectAnalytics.filter(
    (p) => p.burnPercent !== null && p.burnPercent >= 100,
  ).length;
  const readinessChecks: ReadinessCheck[] = [
    {
      id: "project-ownership",
      label: "Project lead coverage",
      passed: projectRows.length === 0 || projectsWithoutLead === 0,
      detail:
        projectsWithoutLead === 0
          ? "Every active project has an assigned lead."
          : `${projectsWithoutLead} active project(s) have no assigned lead.`,
    },
    {
      id: "schedule-discipline",
      label: "Schedule discipline (<15% overdue)",
      passed: overdueRatio < 0.15,
      detail:
        overdueTasks === 0
          ? "Zero overdue tasks across the portfolio."
          : `${overdueTasks} of ${totalNonCanceledTasks} tasks are past due (${Math.round(overdueRatio * 100)}%).`,
    },
    {
      id: "budget-guardrails",
      label: "Budget containment",
      passed: overBudgetCount === 0,
      detail:
        overBudgetCount === 0
          ? "No active projects exceed 100% of allocated budget."
          : `${overBudgetCount} project(s) are currently over budget.`,
    },
    {
      id: "workflow-automation",
      label: "Active workflow automations",
      passed: activeRulesRows.length > 0,
      detail:
        activeRulesRows.length > 0
          ? `${activeRulesRows.length} enabled automation rule(s) monitoring operations.`
          : "No active workflow automations configured yet.",
    },
    {
      id: "approval-queue",
      label: "Approval queue hygiene",
      passed: pendingApprovalsCount <= 5,
      detail:
        pendingApprovalsCount === 0
          ? "Zero pending approvals blocking delivery."
          : `${pendingApprovalsCount} approval request(s) awaiting decision.`,
    },
  ];
  const passedChecks = readinessChecks.filter((c) => c.passed).length;
  const readinessScore = Math.round((passedChecks / readinessChecks.length) * 100);

  return {
    currency: organization.currency,
    generatedAt: now,
    kpis: {
      totalTasks: totalNonCanceledTasks,
      completedTasks,
      completedLast30Days,
      overdueTasks,
      completionRatePercent:
        totalNonCanceledTasks > 0 ? Math.round((completedTasks / totalNonCanceledTasks) * 100) : 0,
      totalMinutes,
      billableMinutes,
      billableUtilizationPercent:
        totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0,
      billableValueCents: billableLaborCents + totalBillableExpCents,
      totalBudgetCents,
      totalSpendCents: totalBudgetedSpendCents,
      portfolioBurnPercent:
        totalBudgetCents > 0
          ? Math.round((totalBudgetedSpendCents / totalBudgetCents) * 100)
          : null,
      atRiskProjectsCount,
      pendingApprovalsCount,
      approvedApprovalsCount,
      avgApprovalTurnaroundHours:
        turnaroundSamples > 0
          ? Math.round((turnaroundTotalMs / turnaroundSamples / (1000 * 60 * 60)) * 10) / 10
          : null,
    },
    statusDistribution: Array.from(statusCounts.entries()).map(([status, count]) => ({
      status,
      count,
    })),
    dailyVelocity: velocityDates.map((d) => ({
      date: d.date,
      label: d.label,
      completedCount: velocityMap.get(d.date) ?? 0,
    })),
    projects: projectAnalytics,
    teamWorkload,
    readiness: {
      score: readinessScore,
      checks: readinessChecks,
    },
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  let str = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) before RFC-4180 quoting.
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportWorkspaceReportCsv(
  actorId: string,
  organizationId: string,
  reportType: "projects" | "time" | "tasks",
): Promise<{ filename: string; csv: string }> {
  const { organization, membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "report:view");

  const stamp = new Date().toISOString().slice(0, 10);

  if (reportType === "projects") {
    const analytics = await getWorkspaceAnalytics(actorId, organizationId);
    const header = [
      "Project Key",
      "Project Name",
      "Client",
      "Status",
      "Health",
      "Completion %",
      "Done Tasks",
      "Total Tasks",
      "Overdue Tasks",
      "Logged Hours",
      "Billable Hours",
      "Currency",
      "Budget",
      "Spend",
      "Burn %",
    ];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...analytics.projects.map((p) =>
        [
          p.projectKey,
          p.projectName,
          p.clientName ?? "Internal",
          p.status,
          p.health,
          p.completionPercent,
          p.doneTasks,
          p.totalTasks,
          p.overdueTasks,
          (p.loggedMinutes / 60).toFixed(2),
          (p.billableMinutes / 60).toFixed(2),
          p.currency,
          p.budgetCents !== null ? (p.budgetCents / 100).toFixed(2) : "",
          (p.spendCents / 100).toFixed(2),
          p.burnPercent ?? "",
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    return { filename: `${organization.slug}-projects-report-${stamp}.csv`, csv: lines.join("\n") };
  }

  if (reportType === "time") {
    const rows = await db
      .select({
        entry: timeEntries,
        projectKey: projects.key,
        projectName: projects.name,
        userName: user.name,
      })
      .from(timeEntries)
      .innerJoin(projects, eq(timeEntries.projectId, projects.id))
      .innerJoin(user, eq(timeEntries.userId, user.id))
      .where(eq(timeEntries.organizationId, organizationId))
      .orderBy(desc(timeEntries.entryDate), desc(timeEntries.createdAt))
      .limit(5000);

    const header = [
      "Date",
      "Project Key",
      "Project Name",
      "Member",
      "Description",
      "Minutes",
      "Hours",
      "Billable",
      "Hourly Rate",
      "Status",
    ];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...rows.map((r) =>
        [
          r.entry.entryDate,
          r.projectKey,
          r.projectName,
          r.userName,
          r.entry.description,
          r.entry.durationMinutes,
          (r.entry.durationMinutes / 60).toFixed(2),
          r.entry.billable ? "Yes" : "No",
          (r.entry.hourlyRateCents / 100).toFixed(2),
          r.entry.status,
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    return { filename: `${organization.slug}-time-report-${stamp}.csv`, csv: lines.join("\n") };
  }

  const rows = await db
    .select({
      task: tasks,
      projectKey: projects.key,
      projectName: projects.name,
      assigneeName: user.name,
    })
    .from(tasks)
    .innerJoin(projects, eq(tasks.projectId, projects.id))
    .leftJoin(user, eq(tasks.assigneeId, user.id))
    .where(eq(tasks.organizationId, organizationId))
    .orderBy(desc(tasks.updatedAt))
    .limit(5000);

  const header = [
    "Task Key",
    "Project",
    "Title",
    "Status",
    "Priority",
    "Assignee",
    "Due Date",
    "Completed At",
  ];
  const lines = [
    header.map(escapeCsvCell).join(","),
    ...rows.map((r) =>
      [
        `${r.projectKey}-${r.task.number}`,
        r.projectName,
        r.task.title,
        r.task.status,
        r.task.priority,
        r.assigneeName ?? "Unassigned",
        r.task.dueDate ?? "",
        r.task.completedAt ? r.task.completedAt.toISOString() : "",
      ]
        .map(escapeCsvCell)
        .join(","),
    ),
  ];
  return { filename: `${organization.slug}-tasks-report-${stamp}.csv`, csv: lines.join("\n") };
}
