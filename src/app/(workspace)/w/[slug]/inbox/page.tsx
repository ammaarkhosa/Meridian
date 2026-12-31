import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { UnifiedInboxView } from "@/features/operations/components/unified-inbox-view";
import { getUnifiedInboxData } from "@/server/services/inbox.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Inbox",
};

export default function InboxPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<InboxSkeleton />}>
      <InboxContent params={params} />
    </Suspense>
  );
}

async function InboxContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization } = await requireWorkspaceAccess(slug);
  const data = await getUnifiedInboxData(session.user.id, organization.id);

  return (
    <FadeIn>
      <UnifiedInboxView organizationId={organization.id} workspaceSlug={slug} data={data} />
    </FadeIn>
  );
}

function InboxSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-96 rounded-xl lg:col-span-7" />
        <Skeleton className="h-96 rounded-xl lg:col-span-5" />
      </div>
    </div>
  );
}
