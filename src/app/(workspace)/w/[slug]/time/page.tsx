import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { TimeTrackerView } from "@/features/finance/components/time-tracker-view";
import { hasPermission } from "@/server/lib/permissions";
import { listTimeEntries } from "@/server/services/finance.service";
import { listProjects } from "@/server/services/project.service";
import { listWorkspaceTasks } from "@/server/services/task.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Time Tracking",
};

export default function TimeTrackingPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<TimeSkeleton />}>
      <TimeTrackingContent params={params} />
    </Suspense>
  );
}

async function TimeTrackingContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "time:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Time tracking is restricted to internal workspace roles.
        </p>
      </div>
    );
  }

  const [entries, projects, tasks] = await Promise.all([
    listTimeEntries(session.user.id, organization.id),
    listProjects(session.user.id, organization.id),
    listWorkspaceTasks(session.user.id, organization.id),
  ]);

  return (
    <FadeIn>
      <TimeTrackerView
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        workspaceCurrency={organization.currency}
        currentUserId={session.user.id}
        canApprove={hasPermission(membership.role, "approval:decide")}
        canViewAll={hasPermission(membership.role, "budget:view")}
        entries={entries}
        projects={projects
          .filter((p) => p.status !== "archived")
          .map((p) => ({ id: p.id, key: p.key, name: p.name, currency: p.currency }))}
        tasks={tasks
          .filter((t) => t.status !== "canceled")
          .map((t) => ({ id: t.id, projectId: t.projectId, key: t.key, title: t.title }))}
      />
    </FadeIn>
  );
}

function TimeSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-16 rounded-xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
