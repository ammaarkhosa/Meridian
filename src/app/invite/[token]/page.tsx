import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { FadeIn } from "@/components/motion/fade-in";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import { AcceptInviteActions } from "@/features/team/components/accept-invite-actions";
import { ROLE_META } from "@/server/lib/permissions";
import { getInvitationByToken } from "@/server/services/member.service";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Workspace invitation",
};

export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={<InviteFallback />}>
      <InviteContent params={params} />
    </Suspense>
  );
}

async function InviteContent({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const [{ token }, session] = await Promise.all([params, getSession()]);
  const invitation = await getInvitationByToken(token);

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-14 items-center justify-between border-b px-6">
        <Link href={routes.home}>
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <FadeIn className="w-full max-w-[420px]">
          {!invitation ? (
            <div className="rounded-xl border bg-card p-6 text-center shadow-xs">
              <p className="text-sm font-semibold">Invitation not found</p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                This link is invalid or no longer exists. Ask your workspace admin for a fresh
                invitation.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-5">
                <Link href={routes.home}>Return to Meridian</Link>
              </Button>
            </div>
          ) : invitation.status !== "pending" ? (
            <div className="rounded-xl border bg-card p-6 text-center shadow-xs">
              <Badge variant="secondary" className="mb-3 capitalize">
                {invitation.status}
              </Badge>
              <p className="text-sm font-semibold">Invitation is no longer active</p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                This invitation to{" "}
                <span className="font-medium text-foreground">{invitation.organization.name}</span>{" "}
                has been {invitation.status}.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-5">
                <Link href={routes.home}>Go to Meridian</Link>
              </Button>
            </div>
          ) : (
            <div className="rounded-xl border bg-card p-6 shadow-xs">
              <Badge variant="secondary" className="mb-4">
                Workspace invitation
              </Badge>
              <h1 className="text-lg font-semibold tracking-tight">
                Join {invitation.organization.name}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {invitation.invitedByName
                  ? `${invitation.invitedByName} invited `
                  : "You were invited ("}
                <span className="font-medium text-foreground">{invitation.email}</span>
                {invitation.invitedByName ? " to join this workspace." : ")."}
              </p>

              <div className="my-5 rounded-lg border bg-subtle px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Assigned role</span>
                  <Badge variant="outline">{ROLE_META[invitation.role].label}</Badge>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {ROLE_META[invitation.role].description}
                </p>
              </div>

              <AcceptInviteActions
                token={token}
                invitedEmail={invitation.email}
                signedInEmail={session?.user.email ?? null}
                organizationName={invitation.organization.name}
              />
            </div>
          )}
        </FadeIn>
      </main>
    </div>
  );
}

function InviteFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Skeleton className="h-72 w-full max-w-[420px] rounded-xl" />
    </div>
  );
}
