import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Meridian collects, uses, secures, and deletes account and workspace data.",
};

const LAST_UPDATED = "December 25, 2026";

export default function PrivacyPolicyPage() {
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
            Legal &amp; Data Safety
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Privacy Policy</h1>
          <p className="mt-2 text-xs text-muted-foreground">Last updated: {LAST_UPDATED}</p>
        </div>

        <article className="mt-8 space-y-8 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">1. Overview</h2>
            <p>
              Meridian provides project, client, financial, and operational management software for
              teams, agencies, and consultancies across web and Android mobile experiences. This
              Privacy Policy explains what personal and workspace information we collect, how we
              process and safeguard it, and how you can exercise your data rights—including
              permanent in-app account deletion.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">2. Information We Collect</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="font-medium text-foreground">Account &amp; Profile Data:</strong>{" "}
                Your name, email address, securely hashed password, optional job title, short bio,
                and preferred timezone.
              </li>
              <li>
                <strong className="font-medium text-foreground">
                  Workspace &amp; Operational Data:
                </strong>{" "}
                Organizations, memberships, client records, projects, tasks, milestones, time
                entries, expenses, documents and revision history, approval records, workflow
                automations, notifications, and audit logs created by you or your workspace members.
              </li>
              <li>
                <strong className="font-medium text-foreground">
                  Session &amp; Security Metadata:
                </strong>{" "}
                Encrypted session tokens stored in HttpOnly cookies, login timestamps, and basic
                request metadata required to prevent unauthorized access.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              3. How We Use Your Information
            </h2>
            <p>
              We process data strictly to deliver, maintain, and secure the Meridian service:
              authenticating sessions, enforcing role-based access controls, synchronizing project
              workflows and notifications, generating workspace analytics and optional operational
              briefs, and preserving workspace audit logs. We do not sell your personal information
              or serve third-party behavioral advertising.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              4. Infrastructure, Storage &amp; Sub-processors
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="font-medium text-foreground">Neon Serverless PostgreSQL:</strong>{" "}
                Encrypted-in-transit (TLS/SSL) relational database storage for account and workspace
                records.
              </li>
              <li>
                <strong className="font-medium text-foreground">Vercel:</strong> Application
                hosting, edge routing, and HTTPS transport security.
              </li>
              <li>
                <strong className="font-medium text-foreground">Optional AI Providers:</strong> Only
                when a workspace administrator explicitly configures an external AI API key,
                aggregated operational metrics are transmitted to generate executive summaries. When
                unconfigured, summaries are computed locally without sending data to third-party AI
                services.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">5. Security Controls</h2>
            <p>
              All traffic is encrypted over HTTPS with Strict Transport Security (HSTS). Passwords
              are salted and hashed using modern key-derivation algorithms and are never stored or
              logged in plain text. Every protected route, Server Action, and API endpoint enforces
              authenticated session validation and workspace/project authorization checks.
            </p>
          </section>

          <section id="account-deletion" className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              6. Data Retention &amp; Permanent Account Deletion
            </h2>
            <p>
              We retain your account and workspace records only while your account remains active.
              You can permanently delete your account directly inside Meridian at any time:
            </p>
            <ol className="list-decimal space-y-1.5 pl-5">
              <li>Sign in to your Meridian workspace.</li>
              <li>
                Open <strong className="font-medium text-foreground">Profile &amp; security</strong>{" "}
                from the account menu in the sidebar (or navigate to{" "}
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                  /w/&lt;workspace&gt;/settings/profile
                </code>
                ).
              </li>
              <li>
                Scroll to <strong className="font-medium text-foreground">Delete account</strong>,
                confirm by typing <code className="font-mono text-xs text-foreground">DELETE</code>{" "}
                and entering your current password.
              </li>
            </ol>
            <p>
              Upon confirmation, your user record, profile, credentials, active sessions, personal
              notifications, memberships, time entries, and any single-member workspace owned solely
              by you are permanently deleted from PostgreSQL. If you are the sole owner of a shared
              workspace with other active teammates, transfer ownership first so shared team data is
              not stranded.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              7. Your Rights &amp; Contact
            </h2>
            <p>
              Depending on your jurisdiction (including GDPR and CCPA), you may request access,
              correction, CSV export, or deletion of your personal data. Workspace administrators
              can export projects, tasks, and time entries directly from the Reports section. For
              privacy inquiries, contact your workspace administrator or reach out via the support
              channel listed on your Meridian deployment.
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 text-xs text-muted-foreground sm:px-6">
          <span>© 2026 Meridian</span>
          <div className="flex items-center gap-4">
            <Link href={routes.privacyPolicy} className="font-medium text-foreground">
              Privacy Policy
            </Link>
            <Link href={routes.terms} className="hover:text-foreground">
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
