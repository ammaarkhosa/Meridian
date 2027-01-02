import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectsPortfolio } from "@/features/projects/components/projects-portfolio";
import { hasPermission } from "@/server/lib/permissions";
import { listClients } from "@/server/services/client.service";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Projects",
};

export default function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ new?: string; client?: string }>;
}) {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectsContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ new?: string; client?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const canCreate = hasPermission(membership.role, "project:create");
  const canViewClients = hasPermission(membership.role, "client:view");
  const canViewMembers = hasPermission(membership.role, "member:view");

  const [projects, clients, memberData] = await Promise.all([
    listProjects(session.user.id, organization.id),
    canViewClients ? listClients(session.user.id, organization.id) : Promise.resolve([]),
    canViewMembers
      ? listWorkspaceMembersAndInvitations(session.user.id, organization.id)
      : Promise.resolve({ members: [], invitations: [] }),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Projects">
        <ProjectsPortfolio
          organizationId={organization.id}
          workspaceSlug={organization.slug}
          workspaceCurrency={organization.currency}
          canViewClients={canViewClients}
          canViewFinance={hasPermission(membership.role, "expense:log")}
          currentUserId={session.user.id}
          canCreate={canCreate}
          projects={projects}
          clients={clients
            .filter((c) => c.status !== "archived")
            .map((c) => ({ id: c.id, name: c.name, code: c.code }))}
          workspaceMembers={memberData.members.map((m) => ({
            userId: m.userId,
            name: m.name,
            email: m.email,
          }))}
          initialNewOpen={query.new === "1"}
          initialClientId={query.client}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function ProjectsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-96" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
