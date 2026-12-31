import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkspaceTasksView } from "@/features/tasks/components/workspace-tasks-view";
import { hasPermission } from "@/server/lib/permissions";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { listProjects } from "@/server/services/project.service";
import { listWorkspaceTasks } from "@/server/services/task.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Tasks",
};

export default function WorkspaceTasksPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<TasksSkeleton />}>
      <WorkspaceTasksContent params={params} />
    </Suspense>
  );
}

async function WorkspaceTasksContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const canViewMembers = hasPermission(membership.role, "member:view");
  const [tasks, projects, memberData] = await Promise.all([
    listWorkspaceTasks(session.user.id, organization.id),
    listProjects(session.user.id, organization.id),
    canViewMembers
      ? listWorkspaceMembersAndInvitations(session.user.id, organization.id)
      : Promise.resolve({ members: [], invitations: [] }),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Tasks">
        <WorkspaceTasksView
          organizationId={organization.id}
          workspaceSlug={organization.slug}
          currentUserId={session.user.id}
          canCreate={hasPermission(membership.role, "task:create")}
          canEdit={hasPermission(membership.role, "task:edit")}
          tasks={tasks}
          projects={projects
            .filter((p) => p.status !== "archived")
            .map((p) => ({ id: p.id, key: p.key, name: p.name }))}
          assignees={memberData.members.map((m) => ({ userId: m.userId, name: m.name }))}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function TasksSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-96" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
