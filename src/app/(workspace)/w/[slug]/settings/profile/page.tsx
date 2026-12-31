import type { Metadata } from "next";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Skeleton } from "@/components/ui/skeleton";
import { ProfileSettingsForm } from "@/features/profile/components/profile-settings-form";
import { SettingsTabs } from "@/features/workspaces/components/settings-tabs";
import { getUserProfile } from "@/server/services/profile.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Profile & Security",
};

export default function ProfileSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileSettingsContent params={params} />
    </Suspense>
  );
}

async function ProfileSettingsContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { session, organization } = await requireWorkspaceAccess(slug);
  const profile = await getUserProfile(session.user.id);

  if (!profile) {
    return null;
  }

  return (
    <FadeIn className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your personal profile and sign-in security.
        </p>
      </div>

      <SettingsTabs slug={organization.slug} />

      <div className="max-w-2xl">
        <ProfileSettingsForm profile={profile} />
      </div>
    </FadeIn>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-10 w-72" />
      <Skeleton className="h-96 max-w-2xl rounded-xl" />
    </div>
  );
}
