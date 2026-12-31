import "server-only";

import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { aiInsights, type InsightProvider, type InsightScope, projects, user } from "@/db/schema";
import { env } from "@/lib/env";
import { formatDuration, formatMoney } from "@/lib/format";
import { textValue } from "@/lib/validations/common";
import { readJsonBody } from "@/server/lib/json-body";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";
import { getWorkspaceAnalytics, type WorkspaceAnalytics } from "./report.service";

export type InsightListItem = {
  id: string;
  projectId: string | null;
  projectKey: string | null;
  projectName: string | null;
  scope: InsightScope;
  provider: InsightProvider;
  model: string;
  headline: string;
  summary: string;
  highlights: string[];
  risks: string[];
  recommendations: string[];
  createdByName: string | null;
  createdAt: Date;
};

const providerEnvelope = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string().min(1).max(16_384) }) }))
    .min(1),
});
const savedLines = z.array(textValue.max(1000)).max(25).catch([]);
const llmResponseSchema = z.object({
  headline: textValue.trim().min(4).max(160),
  summary: textValue.trim().min(10).max(800),
  highlights: z.array(textValue.trim().min(2).max(240)).max(5),
  risks: z.array(textValue.trim().min(2).max(240)).max(5),
  recommendations: z.array(textValue.trim().min(2).max(240)).max(5),
});

export function isAiProviderConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

export async function listInsights(
  actorId: string,
  organizationId: string,
  options?: { projectId?: string; limit?: number },
): Promise<InsightListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "report:view");

  const filters = [eq(aiInsights.organizationId, organizationId)];
  if (options?.projectId) {
    filters.push(eq(aiInsights.projectId, options.projectId));
  }

  const rows = await db
    .select({
      insight: aiInsights,
      projectKey: projects.key,
      projectName: projects.name,
      createdByName: user.name,
    })
    .from(aiInsights)
    .leftJoin(projects, eq(aiInsights.projectId, projects.id))
    .leftJoin(user, eq(aiInsights.createdById, user.id))
    .where(and(...filters))
    .orderBy(desc(aiInsights.createdAt))
    .limit(options?.limit ?? 10);

  return rows.map((r) => ({
    id: r.insight.id,
    projectId: r.insight.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    scope: r.insight.scope,
    provider: r.insight.provider,
    model: r.insight.model,
    headline: r.insight.headline,
    summary: r.insight.summary,
    highlights: savedLines.parse(r.insight.highlights),
    risks: savedLines.parse(r.insight.risks),
    recommendations: savedLines.parse(r.insight.recommendations),
    createdByName: r.createdByName,
    createdAt: r.insight.createdAt,
  }));
}

function buildDeterministicBrief(
  workspaceName: string,
  analytics: WorkspaceAnalytics,
  targetProjectId: string | null,
): z.infer<typeof llmResponseSchema> {
  if (targetProjectId) {
    const project = analytics.projects.find((p) => p.projectId === targetProjectId);
    if (!project) {
      return {
        headline: `${workspaceName}: Project snapshot unavailable`,
        summary: "The selected project has no active operational records yet.",
        highlights: ["Project is registered in workspace portfolio."],
        risks: ["No tasks or time entries logged yet."],
        recommendations: ["Create initial milestones and assign tasks to begin tracking velocity."],
      };
    }

    const highlights: string[] = [
      `${project.doneTasks} of ${project.totalTasks} tasks completed (${project.completionPercent}%).`,
      `${formatDuration(project.loggedMinutes)} logged (${formatDuration(project.billableMinutes)} billable).`,
    ];
    if (project.budgetCents !== null) {
      highlights.push(
        `Budget burn is at ${project.burnPercent ?? 0}% (${formatMoney(project.spendCents, project.currency)} of ${formatMoney(project.budgetCents, project.currency)}).`,
      );
    }

    const risks: string[] = [];
    if (project.overdueTasks > 0) {
      risks.push(`${project.overdueTasks} overdue task(s) require schedule recovery.`);
    }
    if (project.burnPercent !== null && project.burnPercent >= 85) {
      risks.push(`Budget utilization (${project.burnPercent}%) is approaching or exceeding cap.`);
    }
    if (project.health !== "on_track") {
      risks.push(`Project health is currently flagged "${project.health.replace("_", " ")}".`);
    }
    if (risks.length === 0) {
      risks.push("No critical schedule or budget anomalies detected.");
    }

    const recommendations: string[] = [];
    if (project.overdueTasks > 0) {
      recommendations.push(
        `Triage the ${project.overdueTasks} overdue task(s) on ${project.projectKey} and rebalance assignee workload.`,
      );
    }
    if (project.burnPercent !== null && project.burnPercent >= 85) {
      recommendations.push(
        "Review pending expenses and scope change approvals before additional billable work proceeds.",
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        `Maintain current cadence on ${project.projectKey} and share latest deliverables via Client Portal.`,
      );
    }

    return {
      headline: `${project.projectKey} (${project.projectName}): ${project.completionPercent}% complete · ${project.health.replace("_", " ")}`,
      summary: `${project.projectName} has delivered ${project.doneTasks} of ${project.totalTasks} tasks with ${formatDuration(project.loggedMinutes)} tracked to date.${project.burnPercent !== null ? ` Current financial burn stands at ${project.burnPercent}%.` : ""}`,
      highlights,
      risks,
      recommendations,
    };
  }

  const { kpis } = analytics;
  const overBudgetProjects = analytics.projects.filter(
    (p) => p.burnPercent !== null && p.burnPercent >= 90,
  );
  const topOverdueProject = [...analytics.projects].sort(
    (a, b) => b.overdueTasks - a.overdueTasks,
  )[0];

  const highlights: string[] = [
    `${kpis.completedLast30Days} tasks completed in the last 30 days (${kpis.completionRatePercent}% overall completion across ${kpis.totalTasks} active tasks).`,
    `${kpis.billableUtilizationPercent}% billable utilization across ${formatDuration(kpis.totalMinutes)} logged (${formatMoney(kpis.billableValueCents, analytics.currency)} billable value).`,
    kpis.avgApprovalTurnaroundHours !== null
      ? `Average approval turnaround is ${kpis.avgApprovalTurnaroundHours}h (${kpis.approvedApprovalsCount} approved).`
      : `${kpis.approvedApprovalsCount} approval(s) finalized across the workspace.`,
  ];

  const risks: string[] = [];
  if (kpis.overdueTasks > 0) {
    risks.push(
      `${kpis.overdueTasks} overdue task(s) across active projects${topOverdueProject && topOverdueProject.overdueTasks > 0 ? ` (highest in ${topOverdueProject.projectKey}: ${topOverdueProject.overdueTasks})` : ""}.`,
    );
  }
  if (overBudgetProjects.length > 0) {
    risks.push(
      `${overBudgetProjects.length} project(s) at or above 90% budget burn: ${overBudgetProjects.map((p) => `${p.projectKey} (${p.burnPercent}%)`).join(", ")}.`,
    );
  }
  if (kpis.pendingApprovalsCount > 0) {
    risks.push(
      `${kpis.pendingApprovalsCount} pending approval request(s) awaiting stakeholder sign-off.`,
    );
  }
  if (risks.length === 0) {
    risks.push("No active delivery, budget, or approval bottlenecks detected.");
  }

  const recommendations: string[] = [];
  if (kpis.pendingApprovalsCount > 0) {
    recommendations.push(
      "Follow up on pending client and internal approvals to prevent downstream milestone delays.",
    );
  }
  if (overBudgetProjects.length > 0) {
    recommendations.push(
      `Audit labor and expenses on ${overBudgetProjects[0].projectKey} and configure an expense automation alert.`,
    );
  }
  if (kpis.overdueTasks > 0) {
    recommendations.push(
      "Review overdue deliverables with project leads and re-baseline target dates where needed.",
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Portfolio execution is healthy; continue monitoring utilization and weekly task velocity.",
    );
  }

  const healthTag =
    kpis.atRiskProjectsCount > 0
      ? `${kpis.atRiskProjectsCount} project${kpis.atRiskProjectsCount === 1 ? "" : "s"} needing attention`
      : "Portfolio on track";

  return {
    headline: `${workspaceName}: ${healthTag} · ${kpis.completionRatePercent}% delivery completion`,
    summary: `Across ${analytics.projects.length} active project(s), ${workspaceName} has completed ${kpis.completedTasks}/${kpis.totalTasks} tasks with ${kpis.billableUtilizationPercent}% billable utilization.${kpis.portfolioBurnPercent !== null ? ` Portfolio budget burn stands at ${kpis.portfolioBurnPercent}% (${formatMoney(kpis.totalSpendCents, analytics.currency)} of ${formatMoney(kpis.totalBudgetCents, analytics.currency)}).` : ""}`,
    highlights,
    risks,
    recommendations,
  };
}

async function tryGenerateWithOpenAi(
  workspaceName: string,
  analytics: WorkspaceAnalytics,
  targetProjectId: string | null,
): Promise<{ model: string; payload: z.infer<typeof llmResponseSchema> } | null> {
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const model = env.OPENAI_MODEL || "gpt-4o-mini";
  const focusedProject = targetProjectId
    ? analytics.projects.find((p) => p.projectId === targetProjectId)
    : null;

  const contextPayload = focusedProject
    ? { scope: "project", workspaceName, project: focusedProject }
    : {
        scope: "workspace",
        workspaceName,
        currency: analytics.currency,
        kpis: analytics.kpis,
        projects: analytics.projects.slice(0, 12),
        teamWorkload: analytics.teamWorkload.slice(0, 10),
      };

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are an operations analyst for MERIDIAN, a professional services SaaS platform. Return ONLY valid JSON with keys: "headline" (string), "summary" (string), "highlights" (string[]), "risks" (string[]), "recommendations" (string[]). Ground every statement strictly in the supplied metrics.',
          },
          {
            role: "user",
            content: `Produce a concise executive operations brief for this JSON snapshot:\n${JSON.stringify(contextPayload)}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) return null;
    const body = await readJsonBody(response, 64 * 1024);
    if (!body.ok) return null;
    const data = providerEnvelope.safeParse(body.value);
    if (!data.success) return null;
    const rawContent = data.data.choices[0].message.content;
    const parsed = llmResponseSchema.safeParse(JSON.parse(rawContent));
    if (!parsed.success) return null;
    return { model, payload: parsed.data };
  } catch {
    return null;
  }
}

export async function generateExecutiveInsight(
  actorId: string,
  organizationId: string,
  projectId?: string | null,
): Promise<InsightListItem> {
  const { organization, membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "insight:generate",
    "You do not have permission to generate operational insights.",
  );

  const scopedProjectId = projectId || null;
  let projectInfo: { key: string; name: string } | null = null;
  if (scopedProjectId) {
    const [proj] = await db
      .select({ id: projects.id, key: projects.key, name: projects.name })
      .from(projects)
      .where(and(eq(projects.id, scopedProjectId), eq(projects.organizationId, organizationId)))
      .limit(1);
    if (!proj) {
      throw new AppError("NOT_FOUND", "Selected project was not found.");
    }
    projectInfo = { key: proj.key, name: proj.name };
  }

  const analytics = await getWorkspaceAnalytics(actorId, organizationId);
  const aiResult = await tryGenerateWithOpenAi(organization.name, analytics, scopedProjectId);

  const provider: InsightProvider = aiResult ? "openai" : "heuristic";
  const model = aiResult ? aiResult.model : "meridian-analytics-v1";
  const payload =
    aiResult?.payload ?? buildDeterministicBrief(organization.name, analytics, scopedProjectId);
  const scope: InsightScope = scopedProjectId ? "project" : "workspace";

  const [created, [actorRow]] = await Promise.all([
    db.transaction(async (tx) => {
      const id = createId("ins");
      const [row] = await tx
        .insert(aiInsights)
        .values({
          id,
          organizationId,
          projectId: scopedProjectId,
          scope,
          provider,
          model,
          headline: payload.headline,
          summary: payload.summary,
          highlights: payload.highlights,
          risks: payload.risks,
          recommendations: payload.recommendations,
          createdById: actorId,
        })
        .returning();

      await recordActivity(
        {
          organizationId,
          actorId,
          entityType: "insight",
          entityId: id,
          action: "insight.generated",
          summary: projectInfo
            ? `Generated executive brief for ${projectInfo.key} (${provider})`
            : `Generated workspace executive brief (${provider})`,
          metadata: { scope, provider, model, projectId: scopedProjectId },
        },
        tx,
      );

      return row;
    }),
    db.select({ name: user.name }).from(user).where(eq(user.id, actorId)).limit(1),
  ]);

  return {
    id: created.id,
    projectId: created.projectId,
    projectKey: projectInfo?.key ?? null,
    projectName: projectInfo?.name ?? null,
    scope: created.scope,
    provider: created.provider,
    model: created.model,
    headline: created.headline,
    summary: created.summary,
    highlights: created.highlights,
    risks: created.risks,
    recommendations: created.recommendations,
    createdByName: actorRow?.name ?? null,
    createdAt: created.createdAt,
  };
}
