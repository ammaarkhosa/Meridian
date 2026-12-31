import { ActivityIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { FadeIn } from "@/components/motion/fade-in";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/config/site";
import { formatDateTime, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { hasPermission } from "@/server/lib/permissions";
import { listWorkspaceActivity } from "@/server/services/activity.service";
import { requireWorkspaceAccess } from "@/server/session";

export const metadata: Metadata = {
  title: "Activity Log",
};

const ENTITY_FILTERS = [
  { key: "", label: "All events" },
  { key: "project", label: "Projects" },
  { key: "task", label: "Tasks" },
  { key: "milestone", label: "Milestones" },
  { key: "client", label: "Clients" },
  { key: "time_entry", label: "Time" },
  { key: "expense", label: "Expenses" },
  { key: "document", label: "Documents" },
  { key: "approval", label: "Approvals" },
  { key: "automation", label: "Automations" },
  { key: "insight", label: "Insights" },
  { key: "organization", label: "Workspace" },
  { key: "member", label: "Members" },
  { key: "invitation", label: "Invitations" },
] as const;

export default function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  return (
    <Suspense fallback={<ActivitySkeleton />}>
      <ActivityContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ActivityContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { organization, membership } = await requireWorkspaceAccess(slug);

  if (!hasPermission(membership.role, "activity:view")) {
    return (
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm font-medium">Restricted access</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Your role does not include access to the workspace audit log.
        </p>
      </div>
    );
  }

  const activeFilter = ENTITY_FILTERS.some((f) => f.key === query.type) ? (query.type ?? "") : "";
  const events = await listWorkspaceActivity(organization.id, {
    limit: 60,
    entityType: activeFilter || undefined,
  });

  return (
    <FadeIn className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Activity &amp; Audit Log</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Immutable history of workspace changes, membership updates, and operational events.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {ENTITY_FILTERS.map((filter) => {
          const isActive = activeFilter === filter.key;
          const href = filter.key
            ? `${routes.workspaceActivity(slug)}?type=${filter.key}`
            : routes.workspaceActivity(slug);
          return (
            <Link
              key={filter.label}
              href={href}
              className={cn(
                "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "border-brand/40 bg-brand/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        {events.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <ActivityIcon className="size-5 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No matching activity</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Events appear here automatically as workspace actions occur.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Actor</TableHead>
                <TableHead>Event</TableHead>
                <TableHead className="hidden md:table-cell">Action</TableHead>
                <TableHead className="text-right">Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((event) => (
                <TableRow key={event.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <Avatar className="size-6">
                        <AvatarFallback className="text-[10px] font-medium">
                          {getInitials(event.actor?.name ?? "SY")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-sm font-medium">
                        {event.actor?.name ?? "System"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-foreground">{event.summary}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <Badge variant="secondary" className="font-mono text-[11px] font-normal">
                      {event.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular">
                    {formatDateTime(event.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </FadeIn>
  );
}

function ActivitySkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <Skeleton className="h-8 w-80" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
