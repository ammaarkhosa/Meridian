import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CalendarIcon,
  FileTextIcon,
  FolderKanbanIcon,
  ShieldCheckIcon,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import {
  ProjectHealthBadge,
  ProjectStatusBadge,
} from "@/features/projects/components/project-badges";
import { formatDateTime, formatIsoDate } from "@/lib/format";
import { DOCUMENT_STATUS_META } from "@/lib/validations/governance";
import { MILESTONE_STATUS_META } from "@/lib/validations/task";
import { type ClientPortalData } from "@/server/services/portal.service";

type ClientPortalViewProps = {
  workspaceName: string;
  workspaceSlug: string;
  data: ClientPortalData;
};

export function ClientPortalView({ workspaceName, workspaceSlug, data }: ClientPortalViewProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">Client Portal</h1>
            <Badge variant="outline" className="gap-1 text-[11px] font-normal">
              <ShieldCheckIcon className="size-3 text-brand" />
              {data.isExternalClient ? "Stakeholder view" : "Client preview"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.isExternalClient
              ? `Delivery status, shared deliverables, and sign-off requests for ${workspaceName}.`
              : "Preview of client-visible projects, shared deliverables, upcoming milestones, and pending sign-offs."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-[370px]:grid">
          <Button asChild variant="outline" size="sm">
            <Link href={routes.workspaceDocuments(workspaceSlug)}>
              <FileTextIcon />
              Shared documents
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={routes.workspaceApprovals(workspaceSlug)}>
              <BadgeCheckIcon />
              Review approvals
            </Link>
          </Button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="meridian-metrics grid grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Projects</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {data.projects.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">In delivery portal</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Pending approvals</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {data.pendingApprovals.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.pendingApprovals.filter((a) => a.isAssignedToViewer).length} assigned to you
          </p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Shared deliverables</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {data.sharedDocuments.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Client-shared documents</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Upcoming milestones</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">
            {data.upcomingMilestones.length}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Scheduled checkpoints</p>
        </div>
      </div>

      {/* Projects + Pending Approvals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="rounded-xl border bg-card lg:col-span-2">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div className="flex items-center gap-2">
              <FolderKanbanIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Engagements &amp; Delivery Progress</h2>
            </div>
            <Link
              href={routes.workspaceProjects(workspaceSlug)}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              View projects
              <ArrowRightIcon className="size-3" />
            </Link>
          </div>

          {data.projects.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              No active engagements are shared with your account yet.
            </div>
          ) : (
            <ul className="divide-y">
              {data.projects.map((project) => (
                <li key={project.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={routes.workspaceProject(workspaceSlug, project.id)}
                      className="flex min-w-0 items-center gap-2 hover:underline"
                    >
                      <span className="font-mono text-xs text-muted-foreground">{project.key}</span>
                      <span className="truncate text-sm font-medium">{project.name}</span>
                    </Link>
                    <div className="flex items-center gap-2">
                      <ProjectHealthBadge health={project.health} />
                      <ProjectStatusBadge status={project.status} />
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${project.completionPercent}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium tabular">
                      {project.doneTasks}/{project.totalTasks} tasks ({project.completionPercent}%)
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {project.clientName ? `${project.clientName} · ` : ""}Target delivery{" "}
                    {formatIsoDate(project.targetDate)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div className="flex items-center gap-2">
              <BadgeCheckIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Pending Sign-offs</h2>
            </div>
            <Link
              href={routes.workspaceApprovals(workspaceSlug)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Open hub
            </Link>
          </div>

          {data.pendingApprovals.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              All approvals are up to date.
            </div>
          ) : (
            <ul className="divide-y">
              {data.pendingApprovals.map((apr) => (
                <li key={apr.id} className="px-5 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{apr.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {apr.projectKey} · Due {formatIsoDate(apr.dueDate)}
                      </p>
                    </div>
                    {apr.isAssignedToViewer ? (
                      <Badge className="shrink-0 bg-brand text-[10px] text-brand-foreground">
                        Your decision
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-2">
                    <Link
                      href={routes.workspaceApprovals(workspaceSlug)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                    >
                      Review &amp; decide
                      <ArrowRightIcon className="size-3" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Shared Deliverables & Upcoming Milestones */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div className="flex items-center gap-2">
              <FileTextIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Shared Documents &amp; Deliverables</h2>
            </div>
            <span className="text-xs text-muted-foreground">Client-shared only</span>
          </div>

          {data.sharedDocuments.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              No client-shared documents have been published yet.
            </div>
          ) : (
            <ul className="divide-y">
              {data.sharedDocuments.map((doc) => (
                <li key={doc.id}>
                  <Link
                    href={routes.workspaceDocument(workspaceSlug, doc.id)}
                    className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{doc.title}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {doc.projectKey ? `${doc.projectKey} · ` : ""}
                        {doc.category} · Updated {formatDateTime(doc.updatedAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        v{doc.currentVersionNumber}
                      </Badge>
                      <Badge variant="outline" className="text-[11px]">
                        {DOCUMENT_STATUS_META[doc.status].label}
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div className="flex items-center gap-2">
              <CalendarIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Upcoming Milestones</h2>
            </div>
          </div>

          {data.upcomingMilestones.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              No upcoming milestones scheduled.
            </div>
          ) : (
            <ul className="divide-y">
              {data.upcomingMilestones.map((ms) => (
                <li key={ms.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{ms.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {ms.projectKey} · {ms.projectName}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge variant="secondary" className="text-[11px]">
                      {MILESTONE_STATUS_META[ms.status].label}
                    </Badge>
                    <span className="text-xs text-muted-foreground tabular">
                      {formatIsoDate(ms.dueDate)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
