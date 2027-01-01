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

  const overdueCount = data.attentionTasks.filter((t) => t.isOverdue).length;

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

      {/* 3-Pane Triage Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Pane 1: Queue rail */}
        <aside className="rounded-xl border bg-surface-1 p-3 lg:col-span-2">
          <p className="px-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Queues
          </p>
          <div className="mt-2 flex flex-row gap-1 overflow-x-auto lg:flex-col">
            {(
              [
                {
                  key: "all",
                  label: "All activity",
                  count: data.notifications.length,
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
                    "flex min-h-9 shrink-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none lg:w-full",
                    active
                      ? "bg-card text-foreground shadow-2xs ring-1 ring-border"
                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon className={cn("size-3.5 shrink-0", active && "text-brand")} />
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
            <div className="mt-4 hidden rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs lg:block">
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
          <section className="overflow-hidden rounded-xl border bg-card lg:col-span-6">
            <div className="flex items-center justify-between border-b px-5 py-3.5">
              <div className="flex items-center gap-2">
                <BellIcon className="size-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold">Notifications</h2>
              </div>
              <div className="flex items-center gap-1 rounded-lg border bg-surface-1 p-0.5">
                <button
                  type="button"
                  aria-pressed={filter === "all"}
                  onClick={() => void setFilter("all")}
                  className={cn(
                    "cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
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
                    "cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
                    filter === "unread"
                      ? "bg-card text-foreground shadow-2xs"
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
        ) : null}

        {/* Pane 3: Actionable Approvals & Attention Tasks */}
        <div className={cn("space-y-5", queue === "all" ? "lg:col-span-4" : "lg:col-span-10")}>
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
                  {data.pendingApprovals.slice(0, queue === "approvals" ? 20 : 6).map((apr) => (
                    <li key={apr.id}>
                      <Link
                        href={routes.workspaceApprovals(workspaceSlug)}
                        className="flex items-start justify-between gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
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
                  {data.attentionTasks.slice(0, queue === "tasks" ? 25 : 8).map((task) => (
                    <li key={task.id}>
                      <Link
                        href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                        className="block px-5 py-3 transition-colors hover:bg-muted/40"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span className="font-mono text-[11px] text-muted-foreground tabular">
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
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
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
