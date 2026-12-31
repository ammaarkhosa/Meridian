"use client";

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  BellIcon,
  CheckCheckIcon,
  CheckSquareIcon,
  InboxIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/governance/actions";
import { TaskPriorityBadge, TaskStatusBadge } from "@/features/tasks/components/task-badges";
import { formatDateTime, formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { type UnifiedInboxData } from "@/server/services/inbox.service";
import { type NotificationListItem } from "@/server/services/notification.service";

type UnifiedInboxViewProps = {
  organizationId: string;
  workspaceSlug: string;
  data: UnifiedInboxData;
};

export function UnifiedInboxView({ organizationId, workspaceSlug, data }: UnifiedInboxViewProps) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [busy, setBusy] = useState(false);

  const visibleNotifications =
    filter === "unread" ? data.notifications.filter((n) => !n.readAt) : data.notifications;

  async function handleMarkAllRead() {
    setBusy(true);
    try {
      const res = await markAllNotificationsReadAction(organizationId, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success("All notifications marked as read");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenNotification(item: NotificationListItem) {
    if (!item.readAt) {
      await markNotificationReadAction(organizationId, item.id, workspaceSlug);
    }
    if (item.href) {
      router.push(item.href);
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">Inbox</h1>
            {data.unreadNotificationsCount > 0 ? (
              <Badge className="bg-brand text-[11px] text-brand-foreground tabular">
                {data.unreadNotificationsCount} unread
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Unified triage for notifications, pending approvals, and tasks requiring your attention.
          </p>
        </div>

        {data.unreadNotificationsCount > 0 ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={handleMarkAllRead}>
            <CheckCheckIcon />
            Mark all read
          </Button>
        ) : null}
      </div>

      {/* Split-pane desktop layout (Huly / Linear Inbox pattern) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left pane: Activity & Notifications feed */}
        <section className="overflow-hidden rounded-xl border bg-card lg:col-span-7">
          <div className="flex items-center justify-between border-b px-5 py-3.5">
            <div className="flex items-center gap-2">
              <BellIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold">Notifications</h2>
            </div>
            <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => setFilter("all")}
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  filter === "all"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter("unread")}
                className={cn(
                  "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                  filter === "unread"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Unread ({data.unreadNotificationsCount})
              </button>
            </div>
          </div>

          {visibleNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <InboxIcon className="size-5 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">Inbox zero</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {filter === "unread"
                  ? "No unread notifications remaining."
                  : "Mentions, assignments, approvals, and automation alerts appear here."}
              </p>
            </div>
          ) : (
            <ul className="divide-y">
              {visibleNotifications.map((item) => {
                const unread = !item.readAt;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleOpenNotification(item)}
                      className={cn(
                        "flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/40",
                        unread && "bg-brand/5",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          unread ? "bg-brand" : "bg-transparent",
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-sm",
                            unread ? "font-medium" : "text-muted-foreground",
                          )}
                        >
                          {item.title}
                        </p>
                        {item.body ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">{item.body}</p>
                        ) : null}
                        <p className="mt-1 text-[11px] text-muted-foreground/80 tabular">
                          {item.actorName ? `${item.actorName} · ` : ""}
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      {item.href ? (
                        <ArrowRightIcon className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right pane: Actionable Approvals + Assigned Tasks */}
        <div className="space-y-6 lg:col-span-5">
          {/* Pending Approvals */}
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2">
                <BadgeCheckIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Pending Approvals</h2>
              </div>
              <Link
                href={routes.workspaceApprovals(workspaceSlug)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Open hub
              </Link>
            </div>

            {data.pendingApprovals.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-muted-foreground">
                No approvals waiting on you.
              </div>
            ) : (
              <ul className="divide-y">
                {data.pendingApprovals.slice(0, 6).map((apr) => (
                  <li key={apr.id}>
                    <Link
                      href={routes.workspaceApprovals(workspaceSlug)}
                      className="flex items-start justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{apr.title}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {apr.projectKey} · Due {formatIsoDate(apr.dueDate)}
                        </p>
                      </div>
                      {apr.assignedToMe ? (
                        <Badge className="shrink-0 bg-brand text-[10px] text-brand-foreground">
                          Action
                        </Badge>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* My Open / Overdue Tasks */}
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2">
                <CheckSquareIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">My Attention Queue</h2>
              </div>
              <Link
                href={routes.workspaceTasks(workspaceSlug)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                All tasks
              </Link>
            </div>

            {data.attentionTasks.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-muted-foreground">
                No open tasks assigned to you right now.
              </div>
            ) : (
              <ul className="divide-y">
                {data.attentionTasks.slice(0, 8).map((task) => (
                  <li key={task.id}>
                    <Link
                      href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                      className="block px-5 py-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {task.key}
                          </span>
                          <span className="truncate text-sm font-medium">{task.title}</span>
                        </span>
                        {task.isOverdue ? (
                          <Badge variant="destructive" className="shrink-0 gap-1 text-[10px]">
                            <AlertTriangleIcon className="size-2.5" />
                            Overdue
                          </Badge>
                        ) : null}
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <TaskStatusBadge status={task.status} />
                          <TaskPriorityBadge priority={task.priority} />
                        </div>
                        <span className="text-[11px] text-muted-foreground tabular">
                          {formatIsoDate(task.dueDate)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
