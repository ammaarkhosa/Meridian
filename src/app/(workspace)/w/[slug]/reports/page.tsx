import type { Metadata } from "next";
import { Suspense } from "react";

import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportsDashboard } from "@/features/operations/components/reports-dashboard";
import { hasPermission } from "@/server/lib/permissions";
import { isAiProviderConfigured, listInsights } from "@/server/services/insight.service";
import { getWorkspaceAnalytics } from "@/server/services/report.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Reports & Analytics",
};

export default function ReportsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsContent params={params} />
    </Suspense>
  );
}

async function ReportsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "report:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Workspace analytics and exports are limited to internal team roles.
        </p>
      </div>
    );
  }

  const [analytics, insights] = await Promise.all([
    getWorkspaceAnalytics(session.user.id, organization.id),
    listInsights(session.user.id, organization.id, { limit: 10 }),
  ]);

  return (
    <FadeIn>
      <ModuleErrorBoundary moduleName="Reports & Analytics">
        <ReportsDashboard
          organizationId={organization.id}
          workspaceSlug={slug}
          analytics={analytics}
          initialInsights={insights}
          aiConfigured={isAiProviderConfigured()}
          canGenerateInsights={hasPermission(membership.role, "insight:generate")}
        />
      </ModuleErrorBoundary>
    </FadeIn>
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-72" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
