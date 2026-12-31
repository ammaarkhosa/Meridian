import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectDetailView } from "@/features/projects/components/project-detail-view";
import { hasPermission } from "@/server/lib/permissions";
import { listWorkspaceActivity } from "@/server/services/activity.service";
import { listClients } from "@/server/services/client.service";
import { listProjectFinancialSummaries } from "@/server/services/finance.service";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { listProjectMilestones } from "@/server/services/milestone.service";
import { getProjectDetail } from "@/server/services/project.service";
import { listProjectTasks } from "@/server/services/task.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Project",
};

export default function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; projectId: string }>;
  searchParams: Promise<{ tab?: string; task?: string }>;
}) {
  return (
    <Suspense fallback={<ProjectDetailSkeleton />}>
      <ProjectDetailContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectDetailContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; projectId: string }>;
  searchParams: Promise<{ tab?: string; task?: string }>;
}) {
  const [{ slug, projectId }, query] = await Promise.all([params, searchParams]);
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const project = await getProjectDetail(session.user.id, organization.id, projectId);
  if (!project) {
    notFound();
  }

  const canViewClients = hasPermission(membership.role, "client:view");
  const canViewMembers = hasPermission(membership.role, "member:view");
  const canViewActivity = hasPermission(membership.role, "activity:view");
  const canViewBudgets = hasPermission(membership.role, "budget:view");

  const [clients, memberData, tasks, milestones, activity, financeRows] = await Promise.all([
    canViewClients ? listClients(session.user.id, organization.id) : Promise.resolve([]),
    canViewMembers
      ? listWorkspaceMembersAndInvitations(session.user.id, organization.id)
      : Promise.resolve({ members: [], invitations: [] }),
    listProjectTasks(session.user.id, organization.id, project.id),
    listProjectMilestones(session.user.id, organization.id, project.id),
    canViewActivity
      ? listWorkspaceActivity(organization.id, {
          entityType: "project",
          entityId: project.id,
          limit: 30,
        })
      : Promise.resolve([]),
    canViewBudgets
      ? listProjectFinancialSummaries(session.user.id, organization.id, { projectId: project.id })
      : Promise.resolve([]),
  ]);

  return (
    <FadeIn>
      <ProjectDetailView
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        workspaceCurrency={organization.currency}
        canViewClients={canViewClients}
        currentUserId={session.user.id}
        project={project}
        clients={clients
          .filter((c) => c.status !== "archived" || c.id === project.client?.id)
          .map((c) => ({ id: c.id, name: c.name, code: c.code }))}
        workspaceMembers={memberData.members.map((m) => ({
          userId: m.userId,
          name: m.name,
          email: m.email,
        }))}
        tasks={tasks}
        milestones={milestones}
        canCreateTasks={hasPermission(membership.role, "task:create")}
        canEditTasks={hasPermission(membership.role, "task:edit")}
        canDeleteTasks={hasPermission(membership.role, "task:delete")}
        canManageMilestones={
          hasPermission(membership.role, "milestone:manage") || project.canManageMembers
        }
        activity={activity}
        financialSummary={financeRows[0] ?? null}
        initialTab={query.tab}
        initialTaskId={query.task}
      />
    </FadeIn>
  );
}

function ProjectDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-80" />
      <Skeleton className="h-10 w-96" />
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
