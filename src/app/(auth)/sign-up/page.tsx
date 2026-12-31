import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isInternalPath } from "@/lib/safe-links";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { getDefaultWorkspaceSlug } from "@/server/services/organization.service";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; email?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignUpContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; email?: string | string[] }>;
}) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  const safeNext = isInternalPath(params.next) ? params.next : undefined;
  const email =
    typeof params.email === "string" && params.email.length <= 254
      ? params.email.trim()
      : undefined;

  if (session) {
    if (safeNext) {
      redirect(safeNext);
    }
    const slug = await getDefaultWorkspaceSlug(session.user.id);
    redirect(slug ? routes.workspace(slug) : routes.onboarding);
  }

  const signInHref = safeNext
    ? `${routes.signIn}?next=${encodeURIComponent(safeNext)}${email ? `&email=${encodeURIComponent(email)}` : ""}`
    : routes.signIn;

  return (
    <AuthShell
      title="Create your Meridian account"
      description="Create a workspace or join your team."
      footer={
        <>
          Already have an account?{" "}
          <Link href={signInHref} className="font-medium text-foreground hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm nextPath={safeNext} prefillEmail={email} />
    </AuthShell>
  );
}

function AuthPageFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Skeleton className="h-96 w-full max-w-[390px] rounded-xl" />
    </div>
  );
}
