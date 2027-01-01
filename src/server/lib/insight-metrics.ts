import "server-only";

import { z } from "zod";

// A provider only receives the parsed output. New report fields are private by default.
const delivery = z.object({
  totalTasks: z.number(),
  overdueTasks: z.number(),
  billableMinutes: z.number(),
});

const workspaceMetrics = delivery.extend({
  completedTasks: z.number(),
  completedLast30Days: z.number(),
  completionRatePercent: z.number(),
  totalMinutes: z.number(),
  billableUtilizationPercent: z.number(),
  portfolioBurnPercent: z.number().nullable(),
  atRiskProjectsCount: z.number(),
  pendingApprovalsCount: z.number(),
  approvedApprovalsCount: z.number(),
  avgApprovalTurnaroundHours: z.number().nullable(),
});

const projectMetrics = delivery.extend({
  doneTasks: z.number(),
  completionPercent: z.number(),
  loggedMinutes: z.number(),
  burnPercent: z.number().nullable(),
});

type InsightSource = {
  kpis: z.infer<typeof workspaceMetrics>;
  projects: Array<z.infer<typeof projectMetrics> & { projectId: string }>;
};

export function getInsightMetrics(analytics: InsightSource, projectId: string | null) {
  if (projectId !== null) {
    // An archived or unavailable project must never widen the request to its workspace.
    const project = analytics.projects.find((row) => row.projectId === projectId);
    const parsed = projectMetrics.safeParse(project);
    return parsed.success ? { scope: "project", metrics: parsed.data } : null;
  }
  const parsed = workspaceMetrics.safeParse(analytics.kpis);
  return parsed.success ? { scope: "workspace", metrics: parsed.data } : null;
}
