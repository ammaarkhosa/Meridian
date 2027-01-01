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

const LAST_UPDATED = "January 1, 2027";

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
              Privacy Policy explains what personal and workspace information we collect, how we use
              it, and how to delete your account.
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
                Session cookies, login timestamps, and request metadata used to protect your
                account.
              </li>
              <li>
                <strong className="font-medium text-foreground">On this device</strong> — Your
                browser can save pinned projects and unsaved timer details, including descriptions.
                Recent searches and visits may remain during a browser session. Clear site data to
                remove local copies, especially on shared devices.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              3. How We Use Your Information
            </h2>
            <p>
              Meridian uses these records to authenticate users, check permissions, coordinate work,
              deliver notifications, produce reports and optional briefs, and maintain activity
              logs.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              4. Infrastructure, Storage &amp; Sub-processors
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="font-medium text-foreground">Neon Serverless PostgreSQL:</strong>{" "}
                Database storage for account and workspace records.
              </li>
              <li>
                <strong className="font-medium text-foreground">Vercel:</strong> Application
                hosting, edge routing, and HTTPS transport security.
              </li>
              <li>
                <strong className="font-medium text-foreground">Optional OpenAI summaries</strong> —
                The deployment operator can enable OpenAI for all workspaces by configuring a server
                API key. When an authorized user requests a brief, Meridian can send numeric
                summaries for the selected project or workspace, including task counts, time totals,
                budget usage percentages and approval statistics. The request excludes names, record
                IDs, individual workloads and document text. Without a key, Meridian generates
                briefs on its own server. Generated briefs are saved in the workspace.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">5. Security Controls</h2>
            <p>
              Meridian uses password hashing, session cookies and role-based permissions to protect
              workspace records. Production deployments should use HTTPS.
            </p>
          </section>

          <section id="account-deletion" className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              6. Data Retention &amp; Permanent Account Deletion
            </h2>
            <p>
              Account deletion removes your profile and access. Shared workspaces can retain
              projects, documents, revisions, reports and activity records, including personal
              information written into that content. Contact the workspace administrator about
              removing information from shared records.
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
              Deletion removes your account, credentials, sessions, personal notifications,
              memberships and time entries from the application database. It also deletes workspaces
              you own where you are the only active member. If you are the only active owner of a
              workspace with other active members, transfer ownership before deleting your account.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-base font-semibold text-foreground">
              7. Your Rights &amp; Contact
            </h2>
            <p>
              Contact your workspace administrator or deployment operator to ask about access,
              corrections, exports, deletion or backup retention. Administrators can export
              projects, tasks and time entries from Reports.
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-5 text-xs text-muted-foreground sm:px-6">
          <span>© 2027 Meridian</span>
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
