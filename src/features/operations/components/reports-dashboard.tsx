"use client";

import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  BadgeCheckIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  ClockIcon,
  DownloadIcon,
  LightbulbIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { AvatarStack, SuccessCheck, TextStateButton } from "@/components/motion/micro-interactions";
import { NumberRoll } from "@/components/motion/number-roll";
import { SparklineDraw, SpotlightSurface } from "@/components/motion/operational-craft";
import { RadialGauge } from "@/components/motion/radial-gauge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/config/site";
import { generateExecutiveInsightAction } from "@/features/operations/actions";
import { ProjectHealthBadge } from "@/features/projects/components/project-badges";
import { formatDateTime, formatDuration, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TASK_STATUS_META } from "@/lib/validations/task";
import { type InsightListItem } from "@/server/services/insight.service";
import { type WorkspaceAnalytics } from "@/server/services/report.service";

type ReportsDashboardProps = {
  organizationId: string;
  workspaceSlug: string;
  analytics: WorkspaceAnalytics;
  initialInsights: InsightListItem[];
  aiConfigured: boolean;
  canGenerateInsights: boolean;
};

export function ReportsDashboard({
  organizationId,
  workspaceSlug,
  analytics,
  initialInsights,
  aiConfigured,
  canGenerateInsights,
}: ReportsDashboardProps) {
  const router = useRouter();
  const [insights, setInsights] = useState<InsightListItem[]>(initialInsights);
  const [selectedScope, setSelectedScope] = useState<string>("__workspace__");
  const [hoveredDay, setHoveredDay] = useState<{ label: string; count: number } | null>(null);
  const [briefSaved, setBriefSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const { kpis, statusDistribution, dailyVelocity, projects, teamWorkload, readiness } = analytics;
  const maxDailyCount = Math.max(1, ...dailyVelocity.map((d) => d.completedCount));
  const totalStatusCount = Math.max(
    1,
    statusDistribution.reduce((sum, s) => sum + s.count, 0),
  );
  const latestInsight = insights[0] ?? null;

  function handleGenerateInsight() {
    startTransition(async () => {
      const res = await generateExecutiveInsightAction(
        {
          organizationId,
          projectId: selectedScope === "__workspace__" ? null : selectedScope,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      setInsights((prev) => [res.data, ...prev]);
      setBriefSaved(true);
      window.setTimeout(() => setBriefSaved(false), 1800);
      toast.success("Executive brief generated");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Reports &amp; Analytics</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live delivery velocity, billable utilization, budget health, and executive briefs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`/api/w/${workspaceSlug}/reports/export?type=projects`}>
              <DownloadIcon />
              Projects CSV
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/w/${workspaceSlug}/reports/export?type=time`}>
              <DownloadIcon />
              Time CSV
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={`/api/w/${workspaceSlug}/reports/export?type=tasks`}>
              <DownloadIcon />
              Tasks CSV
            </a>
          </Button>
        </div>
      </div>

      {/* Executive KPI Strip (Spotlight Surfaces + NumberFlow Rolling Metrics) */}
      <div className="meridian-metrics grid grid-cols-2 xl:grid-cols-4">
        <SpotlightSurface className="rounded-xl border bg-card p-4.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Delivery completion</span>
            <TrendingUpIcon className="size-3.5" />
          </div>
          <div className="mt-2 flex items-end justify-between gap-2">
            <p className="text-2xl font-semibold tracking-tight tabular">
              <NumberRoll value={kpis.completionRatePercent} suffix="%" />
            </p>
            <SparklineDraw
              values={dailyVelocity.slice(-7).map((d) => d.completedCount)}
              tone="brand"
              width={56}
              height={22}
              ariaLabel="7-day completion velocity"
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="tabular">{kpis.completedLast30Days}</span> done in 30d
            {kpis.overdueTasks > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-destructive">
                {" · "}
                <AlertTriangleIcon className="size-3 shrink-0" />
                {kpis.overdueTasks} past due
              </span>
            ) : (
              " · 0 past due"
            )}
          </p>
        </SpotlightSurface>

        <SpotlightSurface className="rounded-xl border bg-card p-4.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Billable utilization</span>
            <ClockIcon className="size-3.5" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            <NumberRoll value={kpis.billableUtilizationPercent} suffix="%" />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatDuration(kpis.totalMinutes)} logged ·{" "}
            {formatMoney(kpis.billableValueCents, analytics.currency)}
          </p>
        </SpotlightSurface>

        <SpotlightSurface className="rounded-xl border bg-card p-4.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Portfolio budget burn</span>
            <WalletIcon className="size-3.5" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {kpis.portfolioBurnPercent !== null ? (
              <NumberRoll value={kpis.portfolioBurnPercent} suffix="%" />
            ) : (
              "—"
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {kpis.totalBudgetCents > 0
              ? `${formatMoney(kpis.totalSpendCents, analytics.currency)} / ${formatMoney(kpis.totalBudgetCents, analytics.currency)}`
              : "No project budgets set"}
          </p>
        </SpotlightSurface>

        <SpotlightSurface className="rounded-xl border bg-card p-4.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Approval turnaround</span>
            <BadgeCheckIcon className="size-3.5" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {kpis.avgApprovalTurnaroundHours !== null ? (
              <NumberRoll value={kpis.avgApprovalTurnaroundHours} suffix="h" />
            ) : (
              "—"
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {kpis.approvedApprovalsCount} approved · {kpis.pendingApprovalsCount} pending
          </p>
        </SpotlightSurface>
      </div>

      {/* Operational Governance & Readiness Audit (SkillSpector-inspired live checks) */}
      <section className="rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <RadialGauge
              value={readiness.score}
              size={54}
              strokeWidth={5}
              tone={
                readiness.score >= 80
                  ? "success"
                  : readiness.score >= 60
                    ? "warning"
                    : "destructive"
              }
              label="Operational readiness score"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <ShieldCheckIcon className="size-4 text-brand" />
                <h2 className="text-sm font-semibold">Workspace Operational Readiness</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Live audit across project ownership, schedule health, budget guardrails, and
                automations.
              </p>
            </div>
          </div>
          <Badge
            variant={readiness.score >= 80 ? "secondary" : "outline"}
            className="font-mono text-xs tabular"
          >
            Score: {readiness.score}/100
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {readiness.checks.map((check) => (
            <div
              key={check.id}
              className={cn(
                "rounded-lg border p-3 text-xs",
                check.passed ? "bg-muted/20" : "border-warning/40 bg-warning/5",
              )}
            >
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                {check.passed ? (
                  <CheckCircle2Icon className="size-3.5 shrink-0 text-success" />
                ) : (
                  <XCircleIcon className="size-3.5 shrink-0 text-warning" />
                )}
                <span className="truncate">{check.label}</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                {check.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Executive Summary & Optional AI Insights */}
      <section className="rounded-xl border bg-card">
        <div className="flex flex-col gap-3 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-brand" />
              <h2 className="text-sm font-semibold">Executive Brief &amp; Insights</h2>
              <Badge variant="secondary" className="text-[11px] font-normal">
                {aiConfigured ? "AI Provider Connected" : "Deterministic Engine"}
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Generates and archives structured operational summaries directly from live workspace
              metrics.
            </p>
          </div>

          {canGenerateInsights ? (
            <div className="flex flex-wrap items-center gap-2">
              <Select value={selectedScope} onValueChange={setSelectedScope}>
                <SelectTrigger className="h-8 w-[200px] text-xs">
                  <SelectValue placeholder="Select scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__workspace__">Entire workspace</SelectItem>
                  {projects.map((p) => (
                    <SelectItem key={p.projectId} value={p.projectId}>
                      {p.projectKey} · {p.projectName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <TextStateButton
                size="sm"
                state={isPending ? "pending" : briefSaved ? "success" : "idle"}
                idleLabel="Generate brief"
                pendingLabel="Synthesizing..."
                successLabel="Brief saved"
                idleIcon={<SparklesIcon className="size-3.5" />}
                successIcon={<SuccessCheck />}
                onClick={handleGenerateInsight}
                className="min-w-[136px]"
              />
            </div>
          ) : null}
        </div>

        {latestInsight ? (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">{latestInsight.headline}</h3>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">
                  {latestInsight.summary}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {latestInsight.provider === "openai"
                    ? `AI · ${latestInsight.model}`
                    : "Analytics Engine"}
                </Badge>
                <span className="tabular">{formatDateTime(latestInsight.createdAt)}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border bg-muted/25 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <CheckCircle2Icon className="size-3.5 text-success" />
                  Highlights
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                  {latestInsight.highlights.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border bg-muted/25 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <AlertTriangleIcon className="size-3.5 text-warning" />
                  Risks &amp; Bottlenecks
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                  {latestInsight.risks.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border bg-muted/25 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <LightbulbIcon className="size-3.5 text-brand" />
                  Recommendations
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                  {latestInsight.recommendations.map((item, idx) => (
                    <li key={idx} className="leading-relaxed">
                      • {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {insights.length > 1 ? (
              <div className="border-t pt-3">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Recent Brief History ({insights.length})
                </p>
                <ul className="mt-2 divide-y rounded-lg border">
                  {insights.slice(1, 5).map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-foreground">{item.headline}</span>
                      <span className="text-[11px] text-muted-foreground tabular">
                        {item.createdByName ?? "System"} · {formatDateTime(item.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="px-5 py-8 text-center">
            <p className="text-sm font-medium">No executive briefs generated yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Click &ldquo;Generate brief&rdquo; to synthesize live project health, utilization, and
              approval telemetry.
            </p>
          </div>
        )}
      </section>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 14-Day Velocity + Status Breakdown */}
        <section className="rounded-xl border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3Icon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">14-Day Delivery Velocity</h2>
            </div>
            <span className="font-mono text-xs text-muted-foreground tabular">
              {hoveredDay
                ? `${hoveredDay.label}: ${hoveredDay.count} done`
                : `${kpis.completedTasks} / ${kpis.totalTasks} tasks done`}
            </span>
          </div>

          <div
            className="mt-5 flex h-36 items-end gap-1.5"
            role="img"
            aria-label="Tasks completed per day over the last 14 days"
            onMouseLeave={() => setHoveredDay(null)}
          >
            {dailyVelocity.map((point) => {
              const heightPercent =
                point.completedCount > 0
                  ? Math.max(12, Math.round((point.completedCount / maxDailyCount) * 100))
                  : 4;
              return (
                <button
                  key={point.date}
                  type="button"
                  onMouseEnter={() =>
                    setHoveredDay({ label: point.label, count: point.completedCount })
                  }
                  onFocus={() => setHoveredDay({ label: point.label, count: point.completedCount })}
                  className="group flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1.5 rounded-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`${point.label}: ${point.completedCount} completed`}
                  title={`${point.label}: ${point.completedCount} completed`}
                >
                  <span className="text-[10px] text-muted-foreground tabular opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {point.completedCount}
                  </span>
                  <div
                    className={cn(
                      "w-full rounded-t-sm transition-colors",
                      point.completedCount > 0
                        ? "bg-brand/85 group-hover:bg-brand group-focus-visible:bg-brand"
                        : "bg-muted",
                    )}
                    style={{ height: `${heightPercent}%` }}
                  />
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>{dailyVelocity[0]?.label}</span>
            <span>{dailyVelocity[Math.floor(dailyVelocity.length / 2)]?.label}</span>
            <span>{dailyVelocity[dailyVelocity.length - 1]?.label}</span>
          </div>

          {/* Status distribution bar */}
          <div className="mt-6 border-t pt-4">
            <p className="text-xs font-medium text-muted-foreground">Task status distribution</p>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
              {statusDistribution
                .filter((s) => s.count > 0)
                .map((s) => (
                  <div
                    key={s.status}
                    style={{ width: `${(s.count / totalStatusCount) * 100}%` }}
                    className={cn(TASK_STATUS_META[s.status].dotClass)}
                    title={`${TASK_STATUS_META[s.status].label}: ${s.count}`}
                  />
                ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {statusDistribution.map((s) => (
                <div key={s.status} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <span
                      className={cn("size-2 rounded-full", TASK_STATUS_META[s.status].dotClass)}
                    />
                    {TASK_STATUS_META[s.status].label}
                  </span>
                  <span className="font-medium text-foreground tabular">{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Project Portfolio Health & Burn */}
        <section className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4">
            <h2 className="text-sm font-semibold">Project Delivery &amp; Burn</h2>
            <span className="text-xs text-muted-foreground">{projects.length} active</span>
          </div>

          {projects.length === 0 ? (
            <div className="px-5 py-12 text-center text-xs text-muted-foreground">
              No active projects in this workspace yet.
            </div>
          ) : (
            <ul className="max-h-[340px] divide-y overflow-y-auto">
              {projects.map((p) => {
                const burnBarColor =
                  p.burnPercent === null
                    ? "bg-muted-foreground/30"
                    : p.burnPercent >= 100
                      ? "bg-destructive"
                      : p.burnPercent >= 85
                        ? "bg-warning"
                        : "bg-brand";
                return (
                  <li key={p.projectId} className="px-5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={routes.workspaceProject(workspaceSlug, p.projectId)}
                        className="group flex min-w-0 items-center gap-1.5"
                      >
                        <span className="font-mono text-xs text-muted-foreground">
                          {p.projectKey}
                        </span>
                        <span className="truncate text-sm font-medium group-hover:underline">
                          {p.projectName}
                        </span>
                        <ArrowUpRightIcon className="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                      </Link>
                      <ProjectHealthBadge health={p.health} />
                    </div>

                    <div className="mt-2 grid grid-cols-2 gap-4 text-[11px] text-muted-foreground">
                      <div>
                        <div className="flex justify-between">
                          <span>Tasks</span>
                          <span className="font-medium text-foreground tabular">
                            {p.doneTasks}/{p.totalTasks} ({p.completionPercent}%)
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-success"
                            style={{ width: `${p.completionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between">
                          <span>Budget burn</span>
                          <span className="font-medium text-foreground tabular">
                            {p.burnPercent !== null ? `${p.burnPercent}%` : "No budget"}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn("h-full rounded-full", burnBarColor)}
                            style={{ width: `${Math.min(100, p.burnPercent ?? 0)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Team Workload & Utilization Table */}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div className="flex items-center gap-2">
            <UsersIcon className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Team Workload &amp; Utilization</h2>
          </div>
          <div className="flex items-center gap-3">
            <AvatarStack
              people={teamWorkload.map((m) => ({
                id: m.userId,
                name: m.name,
                role: m.role,
              }))}
              maxVisible={5}
            />
            <span className="text-xs text-muted-foreground">
              {teamWorkload.length} internal member{teamWorkload.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>

        {teamWorkload.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-muted-foreground">
            No internal team workload data yet.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Open Tasks</TableHead>
                <TableHead className="text-right">Completed</TableHead>
                <TableHead className="text-right">Logged Time</TableHead>
                <TableHead className="text-right">Billable Share</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teamWorkload.map((member) => (
                <TableRow key={member.userId}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{member.name}</span>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {member.role}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-sm tabular">{member.openTasks}</TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground tabular">
                    {member.completedTasks}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular">
                    {formatDuration(member.totalMinutes)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="ml-auto flex w-28 items-center justify-end gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${member.billableSharePercent}%` }}
                        />
                      </div>
                      <span className="w-9 text-right text-xs font-medium tabular">
                        {member.billableSharePercent}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
