import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ApprovalsHub } from "@/features/governance/components/approvals-hub";
import { hasPermission } from "@/server/lib/permissions";
import { listApprovals } from "@/server/services/approval.service";
import { listDocuments } from "@/server/services/document.service";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Approvals",
};

export default function ApprovalsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ new?: string; project?: string; doc?: string }>;
}) {
  return (
    <Suspense fallback={<ApprovalsSkeleton />}>
      <ApprovalsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ApprovalsContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ new?: string; project?: string; doc?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const canViewMembers = hasPermission(membership.role, "member:view");
  const [approvals, projects, docs, memberData] = await Promise.all([
    listApprovals(session.user.id, organization.id),
    listProjects(session.user.id, organization.id),
    listDocuments(session.user.id, organization.id),
    canViewMembers
      ? listWorkspaceMembersAndInvitations(session.user.id, organization.id)
      : Promise.resolve({ members: [], invitations: [] }),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Approvals">
        <ApprovalsHub
          organizationId={organization.id}
          workspaceSlug={organization.slug}
          currentUserId={session.user.id}
          canRequest={hasPermission(membership.role, "approval:request")}
          canDecideGlobally={hasPermission(membership.role, "approval:decide")}
          approvals={approvals}
          projects={projects
            .filter((p) => p.status !== "archived")
            .map((p) => ({ id: p.id, key: p.key, name: p.name }))}
          documents={docs
            .filter((d) => d.status !== "archived")
            .map((d) => ({ id: d.id, projectId: d.projectId, title: d.title }))}
          approvers={memberData.members.map((m) => ({
            userId: m.userId,
            name: m.name,
            role: m.role,
          }))}
          initialNewOpen={query.new === "1"}
          initialProjectId={query.project}
          initialDocumentId={query.doc}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function ApprovalsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
