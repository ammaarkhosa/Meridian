import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms governing access to and use of the Meridian platform.",
};

const LAST_UPDATED = "December 25, 2026";

export default function TermsPage() {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-md sm:px-6">
        <Link href={routes.home} className="focus-visible:outline-none">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button asChild variant="ghost" size="sm">
            <Link href={routes.home}>
              <ArrowLeftIcon />
              Home
            </Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12 sm:px-6 sm:py-16">
        <div className="border-b pb-6">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
            Legal Agreement
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
            Terms of Service
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">Last updated: {LAST_UPDATED}</p>
        </div>

        <article className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">1. Acceptance of Terms</h2>
            <p>
              By creating an account, accessing a workspace, or using Meridian via web browser or
              Android application, you agree to be bound by these Terms of Service and our{" "}
              <Link
                href={routes.privacyPolicy}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Privacy Policy
              </Link>
              . If you use Meridian on behalf of an organization, you represent that you have
              authority to bind that organization.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              2. Accounts &amp; Workspace Administration
            </h2>
            <p>
              You are responsible for safeguarding your login credentials and all activity performed
              under your account. Workspace Owners and Administrators control team invitations, role
              assignments (Owner, Admin, Manager, Member, Client), client portal sharing, and
              workflow automations within their workspaces.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">3. Customer Data Ownership</h2>
            <p>
              You and your organization retain full ownership of all projects, tasks, documents,
              financial records, and files submitted to Meridian. You grant Meridian only the
              limited technical license required to host, process, display, and back up your data to
              provide the service.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">4. Acceptable Use</h2>
            <p>You agree not to:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Attempt to bypass authentication, role-based access controls, or multi-tenant
                workspace boundaries.
              </li>
              <li>
                Upload unlawful content, malware, or automated traffic designed to degrade platform
                availability.
              </li>
              <li>
                Reverse-engineer, scrape, or resell the service without prior written authorization.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              5. Service Availability &amp; Changes
            </h2>
            <p>
              We work to keep Meridian fast, reliable, and continuously improved. We may release
              updates, security patches, or feature refinements over time and will aim to minimize
              disruption during maintenance windows.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              6. Termination &amp; Account Deletion
            </h2>
            <p>
              You may stop using Meridian and permanently delete your account at any time from{" "}
              <strong className="font-medium text-foreground">Profile &amp; security</strong> inside
              the application. We reserve the right to suspend or terminate accounts that materially
              violate these Terms or jeopardize platform security.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              7. Disclaimers &amp; Limitation of Liability
            </h2>
            <p>
              Meridian is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis to
              the fullest extent permitted by applicable law. Neither Meridian nor its contributors
              shall be liable for indirect, incidental, consequential, or punitive damages arising
              from use of the platform.
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 text-xs text-muted-foreground sm:px-6">
          <span>© 2026 Meridian</span>
          <div className="flex items-center gap-4">
            <Link href={routes.privacyPolicy} className="hover:text-foreground">
              Privacy Policy
            </Link>
            <Link href={routes.terms} className="font-medium text-foreground">
              Terms of Service
            </Link>
            <Link href={routes.signIn} className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
