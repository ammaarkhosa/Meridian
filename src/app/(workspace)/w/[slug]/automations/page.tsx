import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { AutomationsHub } from "@/features/operations/components/automations-hub";
import { hasPermission } from "@/server/lib/permissions";
import { listAutomationRules, listAutomationRuns } from "@/server/services/automation.service";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Workflow Automation",
};

export default function AutomationsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<AutomationsSkeleton />}>
      <AutomationsContent params={params} />
    </Suspense>
  );
}

async function AutomationsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "automation:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Workflow automations are available only to internal workspace roles.
        </p>
      </div>
    );
  }

  const [rules, runs, projects, memberData] = await Promise.all([
    listAutomationRules(session.user.id, organization.id),
    listAutomationRuns(session.user.id, organization.id, 40),
    listProjects(session.user.id, organization.id),
    listWorkspaceMembersAndInvitations(session.user.id, organization.id),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Workflow Automation">
        <AutomationsHub
          organizationId={organization.id}
          workspaceSlug={slug}
          canManage={hasPermission(membership.role, "automation:manage")}
          rules={rules}
          runs={runs}
          projects={projects
            .filter((p) => p.status !== "archived")
            .map((p) => ({ id: p.id, key: p.key, name: p.name }))}
          members={memberData.members.map((m) => ({
            userId: m.userId,
            name: m.name,
            role: m.role,
          }))}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function AutomationsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
