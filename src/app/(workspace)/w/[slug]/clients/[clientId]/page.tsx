import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientDetailView } from "@/features/clients/components/client-detail-view";
import { hasPermission } from "@/server/lib/permissions";
import { listWorkspaceActivity } from "@/server/services/activity.service";
import { getClientById } from "@/server/services/client.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Client",
};

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ slug: string; clientId: string }>;
}) {
  return (
    <Suspense fallback={<ClientDetailSkeleton />}>
      <ClientDetailContent params={params} />
    </Suspense>
  );
}

async function ClientDetailContent({
  params,
}: {
  params: Promise<{ slug: string; clientId: string }>;
}) {
  const { slug, clientId } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "client:view")) {
    notFound();
  }

  const client = await getClientById(session.user.id, organization.id, clientId);
  if (!client) {
    notFound();
  }

  const [projects, activity] = await Promise.all([
    listProjects(session.user.id, organization.id, { clientId: client.id }),
    hasPermission(membership.role, "activity:view")
      ? listWorkspaceActivity(organization.id, {
          entityType: "client",
          entityId: client.id,
          limit: 25,
        })
      : Promise.resolve([]),
  ]);

  return (
    <FadeIn>
      <ClientDetailView
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        workspaceCurrency={organization.currency}
        canManageClient={hasPermission(membership.role, "client:manage")}
        canCreateProject={hasPermission(membership.role, "project:create")}
        client={client}
        projects={projects}
        activity={activity}
      />
    </FadeIn>
  );
}

function ClientDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-72" />
      <Skeleton className="h-10 w-80" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
