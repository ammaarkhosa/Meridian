"use client";

import {
  ArchiveIcon,
  ArrowLeftIcon,
  ExternalLinkIcon,
  FolderKanbanIcon,
  Loader2Icon,
  MailIcon,
  PhoneIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/site";
import { type ClientStatus } from "@/db/schema/clients";
import { archiveClientAction } from "@/features/clients/actions";
import { safeWebsite } from "@/lib/safe-links";
import { formatDateTime, formatIsoDate, formatMoney, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSubmission } from "@/lib/use-submission";
import { PROJECT_HEALTH_META, PROJECT_STATUS_META } from "@/lib/validations/project";
import { type ActivityItem } from "@/server/services/activity.service";
import { type ProjectSummaryItem } from "@/server/services/project.service";

import { ClientForm } from "./client-form";
import { ClientStatusBadge } from "./client-status-badge";

type ClientDetailViewProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  canManageClient: boolean;
  canCreateProject: boolean;
  client: {
    id: string;
    name: string;
    code: string;
    industry: string | null;
    website: string | null;
    primaryContactName: string | null;
    primaryContactEmail: string | null;
    primaryContactPhone: string | null;
    billingEmail: string | null;
    currency: string | null;
    status: ClientStatus;
    notes: string | null;
  };
  projects: ProjectSummaryItem[];
  activity: ActivityItem[];
};

export function ClientDetailView({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  canManageClient,
  canCreateProject,
  client,
  projects,
  activity,
}: ClientDetailViewProps) {
  const router = useRouter();
  const [archiveOpen, setArchiveOpen] = useState(false);
  const { pending: archiving, begin, finish } = useSubmission(toast.error);
  const website = safeWebsite(client.website);

  async function handleArchive() {
    if (!canManageClient || !begin()) return;
    setArchiveOpen(false);
    try {
      const res = await archiveClientAction({ organizationId, clientId: client.id }, workspaceSlug);
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        toast.success(`Archived "${client.name}"`);
        router.refresh();
      }
    } catch {
      toast.error("Could not confirm the archive. Check the client list before trying again.");
    } finally {
      finish();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={routes.workspaceClients(workspaceSlug)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" />
          Clients
        </Link>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant="secondary" className="font-mono text-xs">
                {client.code}
              </Badge>
              <h1 className="text-xl font-semibold tracking-tight">{client.name}</h1>
              <ClientStatusBadge status={client.status} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {client.industry ? <span>{client.industry}</span> : null}
              <span>Currency: {client.currency ?? workspaceCurrency}</span>
              {website ? (
                <a
                  href={website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-foreground hover:underline"
                >
                  Website
                  <ExternalLinkIcon className="size-3" />
                </a>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canCreateProject ? (
              <Button asChild size="sm">
                <Link href={`${routes.workspaceProjects(workspaceSlug)}?new=1&client=${client.id}`}>
                  <PlusIcon />
                  New project
                </Link>
              </Button>
            ) : null}
            {canManageClient && client.status !== "archived" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={archiving}
                onClick={() => setArchiveOpen(true)}
              >
                {archiving ? <Loader2Icon className="animate-spin" /> : <ArchiveIcon />}
                Archive
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-5">
        <TabsList>
          <TabsTrigger value="overview">Overview &amp; Projects ({projects.length})</TabsTrigger>
          <TabsTrigger value="details">Account Details</TabsTrigger>
          <TabsTrigger value="activity">Activity ({activity.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Linked projects */}
            <section className="rounded-xl border bg-card lg:col-span-2">
              <div className="flex items-center justify-between border-b px-5 py-3.5">
                <h2 className="text-sm font-semibold">Engagements &amp; projects</h2>
                <span className="text-xs text-muted-foreground tabular">{projects.length}</span>
              </div>
              {projects.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <FolderKanbanIcon className="size-5 text-muted-foreground" />
                  <p className="mt-3 text-sm font-medium">No projects linked yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Create a project linked to {client.name} to track deliverables, team, and
                    budgets.
                  </p>
                </div>
              ) : (
                <ul className="divide-y">
                  {projects.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={routes.workspaceProject(workspaceSlug, p.id)}
                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs text-muted-foreground">{p.key}</span>
                            <span className="truncate text-sm font-medium">{p.name}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Target: {formatIsoDate(p.targetDate)} · Budget:{" "}
                            {formatMoney(p.budgetCents, p.currency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="gap-1.5 font-normal">
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                PROJECT_HEALTH_META[p.health].dotClass,
                              )}
                            />
                            {PROJECT_HEALTH_META[p.health].label}
                          </Badge>
                          <Badge variant="secondary">{PROJECT_STATUS_META[p.status].label}</Badge>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Contacts & notes rail */}
            <div className="space-y-6">
              <section className="rounded-xl border bg-card p-5">
                <h2 className="text-sm font-semibold">Contacts</h2>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Primary contact</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {client.primaryContactName ?? "Not set"}
                    </dd>
                  </div>
                  {client.primaryContactEmail ? (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <MailIcon className="size-3.5 shrink-0" />
                      <a
                        href={`mailto:${client.primaryContactEmail}`}
                        className="truncate hover:text-foreground"
                      >
                        {client.primaryContactEmail}
                      </a>
                    </div>
                  ) : null}
                  {client.primaryContactPhone ? (
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <PhoneIcon className="size-3.5 shrink-0" />
                      <span>{client.primaryContactPhone}</span>
                    </div>
                  ) : null}
                  {client.billingEmail ? (
                    <div className="border-t pt-2.5">
                      <dt className="text-muted-foreground">Billing email</dt>
                      <dd className="mt-0.5 truncate font-medium text-foreground">
                        {client.billingEmail}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </section>

              {client.notes ? (
                <section className="rounded-xl border bg-card p-5">
                  <h2 className="text-sm font-semibold">Notes</h2>
                  <p className="mt-2 text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
                    {client.notes}
                  </p>
                </section>
              ) : null}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="details">
          <div className="max-w-2xl rounded-xl border bg-card p-6">
            <ClientForm
              organizationId={organizationId}
              workspaceSlug={workspaceSlug}
              workspaceCurrency={workspaceCurrency}
              initial={client}
              disabled={!canManageClient}
              onSuccess={() => router.refresh()}
            />
          </div>
        </TabsContent>

        <TabsContent value="activity">
          <div className="overflow-hidden rounded-xl border bg-card">
            {activity.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-muted-foreground">
                No activity recorded for this client yet.
              </div>
            ) : (
              <ul className="divide-y">
                {activity.map((ev) => (
                  <li key={ev.id} className="flex items-start gap-3 px-5 py-3.5">
                    <Avatar className="mt-0.5 size-7 shrink-0">
                      <AvatarFallback className="text-[10px]">
                        {getInitials(ev.actor?.name ?? "SY")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{ev.actor?.name ?? "System"}</span>{" "}
                        <span className="text-muted-foreground">{ev.summary}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular">
                        {formatDateTime(ev.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {client.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Archived clients are hidden from the default directory while preserving all linked
              projects and history. You can restore them anytime from Account Details.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleArchive}>Archive client</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
