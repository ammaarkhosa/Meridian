import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { DocumentDetailView } from "@/features/governance/components/document-detail-view";
import { hasPermission } from "@/server/lib/permissions";
import { getDocumentDetail } from "@/server/services/document.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Document",
};

export default function DocumentDetailPage({
  params,
}: {
  params: Promise<{ slug: string; documentId: string }>;
}) {
  return (
    <Suspense fallback={<DocDetailSkeleton />}>
      <DocumentDetailContent params={params} />
    </Suspense>
  );
}

async function DocumentDetailContent({
  params,
}: {
  params: Promise<{ slug: string; documentId: string }>;
}) {
  const { slug, documentId } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const doc = await getDocumentDetail(session.user.id, organization.id, documentId);
  if (!doc) {
    notFound();
  }

  return (
    <FadeIn>
      <DocumentDetailView
        organizationId={organization.id}
        workspaceSlug={organization.slug}
        canRequestApproval={hasPermission(membership.role, "approval:request")}
        document={doc}
      />
    </FadeIn>
  );
}

function DocDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-16 w-80" />
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
