import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { isInternalPath } from "@/lib/safe-links";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/site";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { getDefaultWorkspaceSlug } from "@/server/services/organization.service";
import { getSession } from "@/server/session";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; email?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<AuthPageFallback />}>
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}

async function SignInContent({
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

  const signUpHref = safeNext
    ? `${routes.signUp}?next=${encodeURIComponent(safeNext)}${email ? `&email=${encodeURIComponent(email)}` : ""}`
    : routes.signUp;

  return (
    <AuthShell
      title="Sign in to Meridian"
      description="Use your work email and password."
      footer={
        <>
          New to Meridian?{" "}
          <Link href={signUpHref} className="font-medium text-foreground hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm nextPath={safeNext} prefillEmail={email} />
    </AuthShell>
  );
}

function AuthPageFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Skeleton className="h-80 w-full max-w-[390px] rounded-xl" />
    </div>
  );
}
