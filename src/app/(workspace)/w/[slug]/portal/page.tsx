import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientPortalView } from "@/features/operations/components/client-portal-view";
import { getClientPortalData } from "@/server/services/portal.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Client Portal",
};

export default function ClientPortalPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<PortalSkeleton />}>
      <ClientPortalContent params={params} />
    </Suspense>
  );
}

async function ClientPortalContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization } = await requireWorkspaceAccess(slug);
  const data = await getClientPortalData(session.user.id, organization.id);

  return (
    <FadeIn>
      <ClientPortalView workspaceName={organization.name} workspaceSlug={slug} data={data} />
    </FadeIn>
  );
}

function PortalSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
