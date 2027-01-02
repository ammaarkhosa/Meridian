import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import { LandingPage } from "@/features/marketing/components/landing-page";
import { getDefaultWorkspaceSlug } from "@/server/services/organization.service";
import { getSession } from "@/server/session";

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  const session = await getSession();
  if (session) {
    const slug = await getDefaultWorkspaceSlug(session.user.id);
    redirect(slug ? routes.workspace(slug) : routes.onboarding);
  }

  return <LandingPage />;
}

function HomeSkeleton() {
  return (
    <div className="meridian-shimmer flex min-h-svh flex-col bg-background">
      <div className="flex h-16 items-center justify-between border-b px-6">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-36" />
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center gap-5 px-6 py-20">
        <Skeleton className="h-16 w-full max-w-4xl" />
        <Skeleton className="h-11 w-full max-w-md" />
        <Skeleton className="mt-16 h-96 w-full rounded-2xl" />
      </div>
    </div>
  );
}
