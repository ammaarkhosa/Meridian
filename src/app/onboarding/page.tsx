import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { FadeIn } from "@/components/motion/fade-in";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import { CreateWorkspaceForm } from "@/features/workspaces/components/create-workspace-form";
import { listUserOrganizations } from "@/server/services/organization.service";
import { requireSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Create workspace",
};

export default function OnboardingPage() {
  return (
    <Suspense fallback={<OnboardingFallback />}>
      <OnboardingContent />
    </Suspense>
  );
}

async function OnboardingContent() {
  const session = await requireSession(routes.onboarding);
  const existing = await listUserOrganizations(session.user.id);

  return (
    <div className="meridian-entry relative flex min-h-svh flex-col bg-surface-1">
      <header className="relative flex min-h-16 items-center justify-between gap-3 border-b bg-card px-4 sm:px-6">
        <Link href={routes.home}>
          <Logo />
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          {existing.length > 0 ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={routes.workspace(existing[0].slug)}>
                <span className="max-w-[26vw] truncate">Back to {existing[0].name}</span>
              </Link>
            </Button>
          ) : null}
          <ThemeToggle />
        </div>
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-12">
        <FadeIn className="w-full max-w-[490px] rounded-2xl border bg-card p-6 sm:p-9">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-tight">
              {existing.length > 0
                ? "Create another workspace"
                : `Welcome, ${session.user.name.split(" ")[0]}`}
            </h1>
            <p className="text-sm text-muted-foreground">
              A workspace holds your organization&apos;s team, clients, projects, budgets, and audit
              history.
            </p>
          </div>

          <div className="border-t pt-5">
            <CreateWorkspaceForm />
          </div>
        </FadeIn>
      </main>
    </div>
  );
}

function OnboardingFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Skeleton className="h-[420px] w-full max-w-[460px] rounded-xl" />
    </div>
  );
}
