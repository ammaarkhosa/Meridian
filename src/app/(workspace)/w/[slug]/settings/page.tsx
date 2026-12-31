import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { SettingsTabs } from "@/features/workspaces/components/settings-tabs";
import { WorkspaceSettingsForm } from "@/features/workspaces/components/workspace-settings-form";
import { hasPermission } from "@/server/lib/permissions";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Workspace Settings",
};

export default function WorkspaceSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <WorkspaceSettingsContent params={params} />
    </Suspense>
  );
}

async function WorkspaceSettingsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { organization, membership } = await requireWorkspaceAccess(slug);
  const canEdit = hasPermission(membership.role, "workspace:update");

  return (
    <FadeIn className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure workspace identity, operational defaults, and personal preferences.
        </p>
      </div>

      <SettingsTabs slug={organization.slug} />

      <div className="max-w-2xl rounded-xl border bg-card p-6">
        <div className="mb-5">
          <h2 className="text-sm font-semibold">Workspace identity &amp; defaults</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Currency and timezone defaults apply across budgets, time logs, and reports.
          </p>
        </div>

        <WorkspaceSettingsForm
          organization={{
            id: organization.id,
            name: organization.name,
            slug: organization.slug,
            industry: organization.industry,
            timezone: organization.timezone,
            currency: organization.currency,
          }}
          canEdit={canEdit}
        />
      </div>
    </FadeIn>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-80 max-w-2xl rounded-xl" />
    </div>
  );
}
