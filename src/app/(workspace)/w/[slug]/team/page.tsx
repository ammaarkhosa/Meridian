import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { TeamManagement } from "@/features/team/components/team-management";
import { getAssignableRoles, hasPermission } from "@/server/lib/permissions";
import { listWorkspaceMembersAndInvitations } from "@/server/services/member.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Team & Roles",
};

export default function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamContent params={params} />
    </Suspense>
  );
}

async function TeamContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "member:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Your role does not include access to the organization directory.
        </p>
      </div>
    );
  }

  const { members, invitations } = await listWorkspaceMembersAndInvitations(
    session.user.id,
    organization.id,
  );

  return (
    <FadeIn>
      <TeamManagement
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        currentUserId={session.user.id}
        currentUserRole={membership.role}
        canInvite={hasPermission(membership.role, "member:invite")}
        canUpdateRoles={hasPermission(membership.role, "member:update_role")}
        canRemoveMembers={hasPermission(membership.role, "member:remove")}
        assignableRoles={getAssignableRoles(membership.role)}
        members={members}
        invitations={invitations}
      />
    </FadeIn>
  );
}

function TeamSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}
