import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { DocumentsLibrary } from "@/features/governance/components/documents-library";
import { hasPermission } from "@/server/lib/permissions";
import { listDocuments } from "@/server/services/document.service";
import { listProjects } from "@/server/services/project.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Documents",
};

export default function DocumentsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<DocsSkeleton />}>
      <DocumentsContent params={params} />
    </Suspense>
  );
}

async function DocumentsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  const [documents, projects] = await Promise.all([
    listDocuments(session.user.id, organization.id),
    listProjects(session.user.id, organization.id),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Documents">
        <DocumentsLibrary
          organizationId={organization.id}
          workspaceSlug={organization.slug}
          canWrite={hasPermission(membership.role, "document:write")}
          documents={documents}
          projects={projects
            .filter((p) => p.status !== "archived")
            .map((p) => ({ id: p.id, key: p.key, name: p.name }))}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function DocsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-96" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
