import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ClientsDirectory } from "@/features/clients/components/clients-directory";
import { hasPermission } from "@/server/lib/permissions";
import { listClients } from "@/server/services/client.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Clients",
};

export default function ClientsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ClientsSkeleton />}>
      <ClientsContent params={params} />
    </Suspense>
  );
}

async function ClientsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "client:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Client directory access is restricted to internal workspace roles.
        </p>
      </div>
    );
  }

  const clients = await listClients(session.user.id, organization.id);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Clients & CRM">
        <ClientsDirectory
          organizationId={organization.id}
          workspaceSlug={organization.slug}
          workspaceCurrency={organization.currency}
          canManage={hasPermission(membership.role, "client:manage")}
          clients={clients}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function ClientsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-9 w-80" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
