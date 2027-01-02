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
import { parseAsStringLiteral, useQueryState } from "nuqs";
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

const FILTER_VALUES = ["all", "unread"] as const;
const QUEUE_VALUES = ["all", "approvals", "tasks"] as const;

type UnifiedInboxViewProps = {
  organizationId: string;
  workspaceSlug: string;
  data: UnifiedInboxData;
};

/**
 * Chatwoot / AffectUI 3-pane Decision Inbox:
 * - Pane 1 (Left rail): URL-persisted queue & unread triage selector.
 * - Pane 2 (Center stream): Live notifications & workspace alerts feed.
 * - Pane 3 (Right inspector): Actionable pending approvals & assigned attention queue.
 */
export function UnifiedInboxView({ organizationId, workspaceSlug, data }: UnifiedInboxViewProps) {
  const router = useRouter();
  const [filter, setFilter] = useQueryState(
    "filter",
    parseAsStringLiteral(FILTER_VALUES).withDefault("all"),
  );
  const [queue, setQueue] = useQueryState(
    "queue",
    parseAsStringLiteral(QUEUE_VALUES).withDefault("all"),
  );
  const [busy, setBusy] = useState(false);

  // The server returns a recent window and a separate workspace-wide unread count.
  const recentUnread = data.notifications.filter((notification) => !notification.readAt);
  const olderUnreadCount = Math.max(0, data.unreadNotificationsCount - recentUnread.length);
  const visibleNotifications = filter === "unread" ? recentUnread : data.notifications;
  const approvalPreview = data.pendingApprovals.slice(0, 6);
  const taskPreview = data.attentionTasks.slice(0, 8);
  const visibleApprovals = queue === "all" ? approvalPreview : data.pendingApprovals;
  const visibleTasks = queue === "all" ? taskPreview : data.attentionTasks;

  async function handleMarkAllRead() {
    setBusy(true);
    try {
      const res = await markAllNotificationsReadAction(organizationId, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success("All notifications marked as read");
        router.refresh();
      }
    } catch {
      toast.error("Couldn’t mark notifications as read. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenNotification(item: NotificationListItem) {
    if (!item.readAt) {
      try {
        const result = await markNotificationReadAction(organizationId, item.id, workspaceSlug);
        if (!result.ok) toast.error(result.error.message);
      } catch {
        toast.error("Couldn’t mark this notification as read. Try again when online.");
      }
    }
    if (item.href && isWorkspaceLink(item.href)) {
      router.push(item.href);
    }
    router.refresh();
  }

  function isWorkspaceLink(href: string) {
    const workspace = routes.workspace(workspaceSlug);
    return href === workspace || href.startsWith(`${workspace}/`);
  }

  const overdueCount = data.attentionTasks.filter((t) => t.isOverdue).length;

  return (
    <div className="@container space-y-6">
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
            Recent notifications, pending approvals and assigned tasks.
          </p>
        </div>

        {data.unreadNotificationsCount > 0 ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={handleMarkAllRead}>
            <CheckCheckIcon />
            {busy ? "Marking as read…" : "Mark all notifications read"}
          </Button>
        ) : null}
      </div>

      {/* 3-Pane Triage Layout */}
      <div
        className={cn(
          "grid grid-cols-1 items-start gap-5",
          queue === "all"
            ? "@min-[40rem]:grid-cols-2 @min-[56rem]:grid-cols-[11.5rem_minmax(0,1.2fr)_minmax(0,1fr)]"
            : "@min-[56rem]:grid-cols-[11.5rem_minmax(0,1fr)]",
        )}
      >
        {/* Pane 1: Queue rail */}
        <aside className="col-span-full min-w-0 rounded-xl border bg-surface-1 p-2 @min-[56rem]:col-span-1 @min-[56rem]:p-3">
          <p className="px-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Queues
          </p>
          <div className="mt-2 grid grid-cols-3 gap-1 @min-[56rem]:grid-cols-1">
            {(
              [
                {
                  key: "all",
                  label: "All activity",
                  count: visibleNotifications.length + approvalPreview.length + taskPreview.length,
                  icon: InboxIcon,
                },
                {
                  key: "approvals",
                  label: "Approvals",
                  count: data.pendingApprovals.length,
                  icon: BadgeCheckIcon,
                },
                {
                  key: "tasks",
                  label: "My tasks",
                  count: data.attentionTasks.length,
                  icon: CheckSquareIcon,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = queue === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void setQueue(item.key)}
                  className={cn(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1.5 text-xs font-medium transition-colors @min-[30rem]:flex-row @min-[30rem]:justify-between @min-[30rem]:gap-2 @min-[30rem]:px-2.5",
                    active
                      ? "bg-card text-foreground shadow-2xs ring-1 ring-border"
                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon
                      className={cn(
                        "hidden size-3.5 shrink-0 @min-[30rem]:block",
                        active && "text-brand",
                      )}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground tabular">
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {overdueCount > 0 ? (
            <div className="mt-4 hidden rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs @min-[56rem]:block">
              <div className="flex items-center gap-1.5 font-medium text-destructive">
                <AlertTriangleIcon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular">{overdueCount} overdue</span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Past-due items are pinned at the top of your attention queue.
              </p>
            </div>
          ) : null}
        </aside>

        {/* Pane 2: Notifications stream */}
        {queue === "all" ? (
          <section className="min-w-0 overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
              <div className="flex items-center gap-2">
                <BellIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Recent notifications</h2>
              </div>
              <div className="flex items-center gap-1 rounded-lg border bg-surface-1 p-0.5">
                <button
                  type="button"
                  aria-pressed={filter === "all"}
                  onClick={() => void setFilter("all")}
                  className={cn(
                    "min-h-8 min-w-11 rounded-md px-2 text-xs font-medium transition-colors pointer-coarse:min-h-11",
                    filter === "all"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  All
                </button>
                <button
                  type="button"
                  aria-pressed={filter === "unread"}
                  onClick={() => void setFilter("unread")}
                  className={cn(
                    "min-h-8 rounded-md px-2 text-xs font-medium transition-colors pointer-coarse:min-h-11",
                    filter === "unread"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  Unread ({recentUnread.length})
                </button>
              </div>
            </div>

            {olderUnreadCount > 0 ? (
              <p className="border-b bg-surface-1 px-4 py-2.5 text-xs text-muted-foreground">
                {olderUnreadCount} older{" "}
                {olderUnreadCount === 1 ? "notification is" : "notifications are"} still unread
                outside this list.
              </p>
            ) : null}
            {visibleNotifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <InboxIcon className="size-5 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium">
                  {filter === "unread"
                    ? "No recent unread notifications"
                    : "No recent notifications"}
                </p>
                {filter === "unread" && data.notifications.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => void setFilter("all")}
                  >
                    Show all recent notifications
                  </Button>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Mentions, assignments, approvals and automation alerts appear here.
                  </p>
                )}
              </div>
            ) : (
              <ul className="divide-y">
                {visibleNotifications.map((item) => {
                  const unread = !item.readAt;
                  return (
                    <li key={item.id}>
                      <button
                        data-queue-item=""
                        type="button"
                        onClick={() => handleOpenNotification(item)}
                        className={cn(
                          "flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:-outline-offset-2",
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
                          <p className="mt-1 text-[11px] text-muted-foreground tabular">
                            {item.actorName ? `${item.actorName} · ` : ""}
                            {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                        {item.href && isWorkspaceLink(item.href) ? (
                          <ArrowRightIcon className="mt-1 size-3.5 shrink-0 text-muted-foreground" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

        {/* Pane 3: Actionable Approvals & Attention Tasks */}
        <div className="min-w-0 space-y-5">
          {/* Pending Approvals */}
          {queue === "all" || queue === "approvals" ? (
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
                  {visibleApprovals.map((apr) => (
                    <li key={apr.id}>
                      <Link
                        data-queue-item=""
                        href={routes.workspaceApprovals(workspaceSlug)}
                        className="flex items-start justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:-outline-offset-2"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{apr.title}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <span className="font-mono">{apr.projectKey}</span> · Due{" "}
                            <span className="tabular">{formatIsoDate(apr.dueDate)}</span>
                          </p>
                        </div>
                        {apr.assignedToMe ? (
                          <Badge className="shrink-0 bg-brand text-[10px] text-brand-foreground">
                            Action needed
                          </Badge>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {/* My Open / Overdue Tasks */}
          {queue === "all" || queue === "tasks" ? (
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
                  {visibleTasks.map((task) => (
                    <li key={task.id}>
                      <Link
                        data-queue-item=""
                        href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                        className="block px-5 py-3 transition-colors hover:bg-muted/40 focus-visible:-outline-offset-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="max-w-[40%] shrink-0 truncate font-mono text-[11px] whitespace-nowrap text-muted-foreground tabular">
                              {task.key}
                            </span>
                            <span className="truncate text-sm font-medium">{task.title}</span>
                          </span>
                          {task.isOverdue ? (
                            <Badge variant="destructive" className="shrink-0 gap-1 text-[10px]">
                              <AlertTriangleIcon className="size-2.5" aria-hidden="true" />
                              Overdue
                            </Badge>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <TaskStatusBadge status={task.status} />
                            <TaskPriorityBadge priority={task.priority} />
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground tabular">
                            {formatIsoDate(task.dueDate)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
