import {
  ActivityIcon,
  ArrowRightIcon,
  BarChart3Icon,
  BriefcaseBusinessIcon,
  CheckCircle2Icon,
  CircleIcon,
  FolderKanbanIcon,
  InboxIcon,
  PlusIcon,
  ShieldIcon,
  UsersIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProjectSchedule } from "@/components/ui/project-schedule";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PROJECT_STATUS_META } from "@/lib/validations/project";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import {
  ProjectHealthBadge,
  ProjectStatusBadge,
} from "@/features/projects/components/project-badges";
import { LiveActivityFeed } from "@/features/workspaces/components/live-activity-feed";
import { OverviewKpiStrip } from "@/features/workspaces/components/overview-kpi-strip";
import { SeedDemoButton } from "@/features/workspaces/components/seed-demo-button";
import { formatIsoDate } from "@/lib/format";
import { hasPermission, ROLE_META } from "@/server/lib/permissions";
import { listWorkspaceActivity } from "@/server/services/activity.service";
import { getWorkspaceOverviewStats } from "@/server/services/organization.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Overview",
};

export default function WorkspaceOverviewPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <WorkspaceOverviewContent params={params} />
    </Suspense>
  );
}

async function WorkspaceOverviewContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (membership.role === "client") redirect(routes.workspacePortal(slug));
  const canInvite = hasPermission(membership.role, "member:invite");
  const canViewActivity = hasPermission(membership.role, "activity:view");
  const canViewClients = hasPermission(membership.role, "client:view");
  const canViewReports = hasPermission(membership.role, "report:view");
  const canCreateProject = hasPermission(membership.role, "project:create");

  const [stats, recentProjects, recentActivity] = await Promise.all([
    getWorkspaceOverviewStats(organization.id, session.user.id),
    listProjects(session.user.id, organization.id),
    canViewActivity ? listWorkspaceActivity(organization.id, { limit: 8 }) : Promise.resolve([]),
  ]);

  const portfolioPreview = recentProjects.filter((p) => p.status !== "archived").slice(0, 6);
  const roleInfo = ROLE_META[membership.role];
  const scheduled = portfolioPreview.some((p) => p.startDate && p.targetDate);

  const totalTasks = stats.openTasksCount + stats.completedTasksCount;
  const completionPct =
    totalTasks > 0 ? Math.round((stats.completedTasksCount / totalTasks) * 100) : 0;
  const billablePct =
    stats.totalMinutesLogged > 0
      ? Math.round((stats.billableMinutesLogged / stats.totalMinutesLogged) * 100)
      : 0;

  const checklist = [
    {
      label: "Create workspace",
      done: true,
      href: routes.workspaceSettings(slug),
    },
    ...(hasPermission(membership.role, "client:manage")
      ? [
          {
            label: "Add a client",
            done: stats.activeClientsCount > 0,
            href: routes.workspaceClients(slug),
          },
        ]
      : []),
    {
      label: "Create a project",
      hidden: !canCreateProject,
      done: stats.totalProjectsCount > 0,
      href: `${routes.workspaceProjects(slug)}?new=1`,
    },
    {
      label: "Invite a teammate",
      hidden: !canInvite,
      done: stats.activeMembersCount > 1 || stats.pendingInvitationsCount > 0,
      href: routes.workspaceTeam(slug),
    },
  ].filter((item) => !("hidden" in item && item.hidden));

  return (
    <FadeIn className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {organization.name}
            </h1>
            {organization.industry ? (
              <Badge variant="secondary">{organization.industry}</Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Overview · {organization.currency} · {organization.timezone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={routes.workspaceInbox(slug)}>
              <InboxIcon />
              Inbox
            </Link>
          </Button>
          {canViewReports ? (
            <Button asChild variant="outline" size="sm">
              <Link href={routes.workspaceReports(slug)}>
                <BarChart3Icon />
                Reports
              </Link>
            </Button>
          ) : null}
          {canCreateProject ? (
            <Button asChild size="sm">
              <Link href={`${routes.workspaceProjects(slug)}?new=1`}>
                <PlusIcon />
                New project
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <OverviewKpiStrip
        workspaceSlug={slug}
        canViewReports={canViewReports}
        roleLabel={roleInfo.label}
        openTasksCount={stats.openTasksCount}
        completionPct={totalTasks > 0 ? completionPct : null}
        overdueTasksCount={stats.overdueTasksCount}
        myOpenTasksCount={stats.myOpenTasksCount}
        totalMinutesLogged={canViewReports ? stats.totalMinutesLogged : 0}
        billableMinutesLogged={canViewReports ? stats.billableMinutesLogged : 0}
        billablePct={canViewReports ? billablePct : 0}
        activeProjectsCount={stats.activeProjectsCount}
        totalProjectsCount={stats.totalProjectsCount}
        atRiskProjectsCount={stats.atRiskProjectsCount}
        pendingApprovalsCount={stats.pendingApprovalsCount}
      />

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          {/* Active Projects Portfolio */}
          <section className="overflow-hidden rounded-xl border bg-card">
            <Tabs defaultValue={scheduled ? "timeline" : "list"} className="gap-0">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <FolderKanbanIcon className="size-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold">Projects</h2>
                </div>
                {portfolioPreview.length > 0 && (
                  <TabsList aria-label="Project view">
                    <TabsTrigger value="list">List</TabsTrigger>
                    <TabsTrigger value="timeline">Timeline</TabsTrigger>
                  </TabsList>
                )}
                <Link
                  href={routes.workspaceProjects(slug)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  All projects
                  <ArrowRightIcon className="size-3" />
                </Link>
              </div>

              <TabsContent value="list">
                {portfolioPreview.length === 0 ? (
                  <div className="px-5 py-10 text-center">
                    <p className="text-sm font-medium">No active projects yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {canCreateProject
                        ? "Start with your own project or explore a workspace with sample clients and tasks."
                        : "Ask a project lead to add you to a project."}
                    </p>
                    {canCreateProject ? (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                        <SeedDemoButton organizationId={organization.id} workspaceSlug={slug} />
                        <Button asChild size="sm">
                          <Link href={`${routes.workspaceProjects(slug)}?new=1`}>
                            <PlusIcon />
                            Create project
                          </Link>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <ul className="divide-y">
                    {portfolioPreview.map((project) => (
                      <li key={project.id}>
                        <Link
                          href={routes.workspaceProject(slug, project.id)}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-muted-foreground">
                                {project.key}
                              </span>
                              <span className="truncate text-sm font-medium">{project.name}</span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {project.client ? project.client.name : "Internal"} · Target{" "}
                              {formatIsoDate(project.targetDate)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <ProjectHealthBadge health={project.health} />
                            <ProjectStatusBadge status={project.status} />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
              <TabsContent value="timeline">
                <ProjectSchedule
                  rows={portfolioPreview.map((p) => ({
                    id: p.id,
                    name: p.name,
                    start: p.startDate,
                    end: p.targetDate,
                    href: routes.workspaceProject(slug, p.id),
                    owner: p.lead?.name ?? null,
                    label: PROJECT_STATUS_META[p.status]?.label ?? "Unknown",
                    tone:
                      p.health === "off_track"
                        ? "rose"
                        : p.health === "at_risk"
                          ? "amber"
                          : p.status === "planning"
                            ? "blue"
                            : p.status === "on_hold"
                              ? "slate"
                              : "pine",
                  }))}
                />
              </TabsContent>
            </Tabs>
          </section>

          {/* Recent Activity */}
          <section className="rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ActivityIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Recent activity</h2>
              </div>
              {canViewActivity ? (
                <Link
                  href={routes.workspaceActivity(slug)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Full audit log
                  <ArrowRightIcon className="size-3" />
                </Link>
              ) : null}
            </div>

            {!canViewActivity ? (
              <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                Audit activity is restricted to internal workspace roles.
              </div>
            ) : (
              <LiveActivityFeed
                events={recentActivity.map((event) => ({
                  id: event.id,
                  actorName: event.actor?.name ?? "System",
                  summary: event.summary,
                  action: event.action,
                  createdAt:
                    event.createdAt instanceof Date && Number.isFinite(event.createdAt.getTime())
                      ? event.createdAt.toISOString()
                      : "",
                }))}
              />
            )}
          </section>
        </div>

        {/* Right rail: Quick Navigation + Role + Checklist */}
        <div className="space-y-6">
          {canViewClients ? (
            <section className="rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <BriefcaseBusinessIcon className="size-4 text-muted-foreground" />
                  Shortcuts
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <Link
                  href={routes.workspaceClients(slug)}
                  className="rounded-lg border bg-muted/25 px-3 py-2 font-medium transition-colors hover:border-brand/40 hover:text-brand"
                >
                  Clients ({stats.activeClientsCount})
                </Link>
                <Link
                  href={routes.workspaceTasks(slug)}
                  className="rounded-lg border bg-muted/25 px-3 py-2 font-medium transition-colors hover:border-brand/40 hover:text-brand"
                >
                  Tasks
                </Link>
                <Link
                  href={routes.workspaceBudgets(slug)}
                  className="rounded-lg border bg-muted/25 px-3 py-2 font-medium transition-colors hover:border-brand/40 hover:text-brand"
                >
                  Budgets
                </Link>
                <Link
                  href={routes.workspaceTeam(slug)}
                  className="flex items-center gap-1.5 rounded-lg border bg-muted/25 px-3 py-2 font-medium transition-colors hover:border-brand/40 hover:text-brand"
                >
                  <UsersIcon className="size-3" />
                  Team ({stats.activeMembersCount})
                </Link>
              </div>
            </section>
          ) : null}

          <section className="rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <ShieldIcon className="size-4 text-muted-foreground" />
                Your access
              </span>
              <Badge variant="outline">{roleInfo.label}</Badge>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {roleInfo.description}
            </p>
          </section>

          <section className="rounded-xl border bg-card p-5">
            <h2 className="text-sm font-semibold">Workspace setup</h2>
            <ul className="mt-3 space-y-2.5">
              {checklist.map((item) => (
                <li key={item.label}>
                  <Link
                    href={item.href}
                    className="group flex items-start gap-2.5 text-xs transition-colors hover:text-foreground"
                  >
                    {item.done ? (
                      <CheckCircle2Icon className="mt-0.5 size-3.5 shrink-0 text-success" />
                    ) : (
                      <CircleIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60" />
                    )}
                    <span
                      className={
                        item.done
                          ? "text-muted-foreground line-through"
                          : "font-medium text-foreground group-hover:underline"
                      }
                    >
                      {item.label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </FadeIn>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl xl:grid-cols-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
