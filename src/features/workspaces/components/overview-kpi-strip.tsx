"use client";

import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";

import { NumberRoll } from "@/components/motion/number-roll";
import { routes } from "@/config/site";
import { formatDuration } from "@/lib/format";

type OverviewKpiStripProps = {
  workspaceSlug: string;
  canViewReports: boolean;
  roleLabel: string;
  openTasksCount: number;
  completionPct: number | null;
  overdueTasksCount: number;
  myOpenTasksCount: number;
  totalMinutesLogged: number;
  billableMinutesLogged: number;
  billablePct: number;
  activeProjectsCount: number;
  totalProjectsCount: number;
  atRiskProjectsCount: number;
  pendingApprovalsCount: number;
};

export function OverviewKpiStrip(data: OverviewKpiStripProps) {
  const { workspaceSlug: slug } = data;
  const count = (value: number) =>
    Number.isSafeInteger(value) && value >= 0 ? <NumberRoll value={value} /> : "—";
  const stats = [
    {
      title: "Open tasks",
      value: count(data.openTasksCount),
      href: routes.workspaceTasks(slug),
      note:
        data.overdueTasksCount > 0 ? (
          <span className="font-medium text-destructive">{data.overdueTasksCount} overdue</span>
        ) : data.completionPct !== null ? (
          <>{count(data.completionPct)}% complete</>
        ) : (
          <>Assigned to you · {count(data.myOpenTasksCount)}</>
        ),
    },
    {
      title: "Active projects",
      value: count(data.activeProjectsCount),
      href: routes.workspaceProjects(slug),
      note:
        data.atRiskProjectsCount > 0 ? (
          <span className="font-medium text-warning">{data.atRiskProjectsCount} at risk</span>
        ) : (
          <>Total · {count(data.totalProjectsCount)}</>
        ),
    },
    data.canViewReports
      ? {
          title: "Time tracked",
          value: formatDuration(data.totalMinutesLogged),
          href: routes.workspaceTime(slug),
          note: (
            <>
              {formatDuration(data.billableMinutesLogged)} billable
              {data.totalMinutesLogged > 0 && Number.isFinite(data.billablePct)
                ? " · " + data.billablePct + "%"
                : ""}
            </>
          ),
        }
      : {
          title: "Your role",
          value: data.roleLabel,
          href: routes.workspaceProfile(slug),
          note: "Profile and settings",
        },
    {
      title: "Pending approvals",
      value: count(data.pendingApprovalsCount),
      href: routes.workspaceApprovals(slug),
      note: data.pendingApprovalsCount === 0 ? "No requests pending" : "Review requests",
    },
  ];
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border bg-card xl:grid-cols-4">
      {stats.map((stat) => (
        <Link
          key={stat.title}
          href={stat.href}
          className="group min-w-0 border-border p-3.5 transition-colors even:border-l hover:bg-surface-1 focus-visible:-outline-offset-3 max-xl:nth-[n+3]:border-t sm:p-5 xl:not-first:border-l"
        >
          <span className="flex items-center justify-between gap-1 text-[13px] font-medium text-muted-foreground">
            {stat.title}
            <ArrowUpRightIcon
              aria-hidden
              className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand"
            />
          </span>
          <div className="mt-2 text-2xl font-semibold tracking-tight tabular group-hover:text-brand sm:text-3xl">
            {stat.value}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{stat.note}</div>
        </Link>
      ))}
    </div>
  );
}
