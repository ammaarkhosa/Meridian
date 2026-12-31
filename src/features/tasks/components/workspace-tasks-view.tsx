"use client";

import {
  CalendarIcon,
  CheckSquareIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  KanbanIcon,
  ListIcon,
  LockIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AnimatedCheckbox } from "@/components/motion/micro-interactions";
import { DissolveSearchInput } from "@/components/motion/operational-craft";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/config/site";
import { type TaskPriority, type TaskStatus } from "@/db/schema/tasks";
import { updateTaskAction } from "@/features/tasks/actions";
import { formatIsoDate, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  BOARD_COLUMNS,
  TASK_PRIORITY_META,
  TASK_PRIORITY_VALUES,
  TASK_STATUS_META,
} from "@/lib/validations/task";
import { type ProjectTaskItem } from "@/server/services/task.service";

import {
  CreateTaskDialog,
  type TaskAssigneeOption,
  type TaskProjectOption,
} from "./create-task-dialog";
import { TaskPriorityBadge, TaskStatusBadge } from "./task-badges";

const SCOPE_VALUES = ["mine", "open", "blocked", "done"] as const;
const TASK_VIEW_VALUES = ["list", "board", "calendar"] as const;

type ScopeTab = (typeof SCOPE_VALUES)[number];
type BoardGroupBy = "status" | "priority";

const SCOPE_TABS: Array<{ key: ScopeTab; label: string }> = [
  { key: "mine", label: "Assigned to me" },
  { key: "open", label: "All open" },
  { key: "blocked", label: "Blocked" },
  { key: "done", label: "Completed" },
];

type WorkspaceTasksViewProps = {
  organizationId: string;
  workspaceSlug: string;
  currentUserId: string;
  canCreate: boolean;
  canEdit: boolean;
  tasks: ProjectTaskItem[];
  projects: TaskProjectOption[];
  assignees: TaskAssigneeOption[];
};

function buildCalendarCells(year: number, monthIndex: number) {
  const firstDayOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const startWeekday = firstDayOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const cells: Array<{ iso: string | null; day: number | null }> = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push({ iso: null, day: null });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const m = String(monthIndex + 1).padStart(2, "0");
    const dayStr = String(d).padStart(2, "0");
    cells.push({ iso: `${year}-${m}-${dayStr}`, day: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ iso: null, day: null });
  }
  return cells;
}

export function WorkspaceTasksView({
  organizationId,
  workspaceSlug,
  currentUserId,
  canCreate,
  canEdit,
  tasks,
  projects,
  assignees,
}: WorkspaceTasksViewProps) {
  const router = useRouter();
  const [scope, setScope] = useQueryState(
    "scope",
    parseAsStringLiteral(SCOPE_VALUES).withDefault("open"),
  );
  const [viewMode, setViewMode] = useQueryState(
    "view",
    parseAsStringLiteral(TASK_VIEW_VALUES).withDefault("list"),
  );
  const [boardGroupBy, setBoardGroupBy] = useState<BoardGroupBy>("status");
  const [projectFilter, setProjectFilter] = useQueryState(
    "project",
    parseAsString.withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getUTCFullYear());
  const [calMonth, setCalMonth] = useState(now.getUTCMonth());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (scope === "mine") {
        if (t.assignee?.id !== currentUserId) return false;
        if (t.status === "done" || t.status === "canceled") return false;
      } else if (scope === "open") {
        if (t.status === "done" || t.status === "canceled") return false;
      } else if (scope === "blocked") {
        if (!t.isBlocked) return false;
      } else if (scope === "done") {
        if (t.status !== "done") return false;
      }

      if (projectFilter !== "all" && t.projectId !== projectFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.key.toLowerCase().includes(q) ||
        t.projectName.toLowerCase().includes(q)
      );
    });
  }, [currentUserId, projectFilter, query, scope, tasks]);

  const tasksByDueDate = useMemo(() => {
    const map = new Map<string, ProjectTaskItem[]>();
    for (const t of filtered) {
      if (!t.dueDate) continue;
      const list = map.get(t.dueDate) ?? [];
      list.push(t);
      map.set(t.dueDate, list);
    }
    return map;
  }, [filtered]);

  const calendarCells = useMemo(() => buildCalendarCells(calYear, calMonth), [calYear, calMonth]);
  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
        new Date(Date.UTC(calYear, calMonth, 1)),
      ),
    [calYear, calMonth],
  );

  async function handleToggleDone(task: ProjectTaskItem) {
    if (!canEdit) return;
    setBusyId(task.id);
    try {
      const nextStatus: TaskStatus = task.status === "done" ? "todo" : "done";
      const res = await updateTaskAction(
        { organizationId, taskId: task.id, status: nextStatus },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleQuickStatusMove(task: ProjectTaskItem, status: TaskStatus) {
    if (!canEdit || task.status === status) return;
    setBusyId(task.id);
    try {
      const res = await updateTaskAction(
        { organizationId, taskId: task.id, status },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(calYear, calMonth + delta, 1));
    setCalYear(next.getUTCFullYear());
    setCalMonth(next.getUTCMonth());
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Tasks</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track assigned deliverables across List, Board, and Calendar views.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Multi-view switcher (List / Board / Calendar) */}
          <div className="flex items-center gap-0.5 rounded-lg border bg-muted/40 p-0.5">
            {(
              [
                { id: "list", label: "List", icon: ListIcon },
                { id: "board", label: "Board", icon: KanbanIcon },
                { id: "calendar", label: "Calendar", icon: CalendarIcon },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              const active = viewMode === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => void setViewMode(v.id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          {canCreate && projects.length > 0 ? (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <PlusIcon />
              New task
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {SCOPE_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => void setScope(tab.key)}
              className={cn(
                "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                scope === tab.key
                  ? "border-brand/40 bg-brand/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === "board" ? (
            <Select value={boardGroupBy} onValueChange={(v) => setBoardGroupBy(v as BoardGroupBy)}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="status">Group: Status</SelectItem>
                <SelectItem value="priority">Group: Priority</SelectItem>
              </SelectContent>
            </Select>
          ) : null}

          <DissolveSearchInput
            value={query}
            onChange={(next) => void setQuery(next)}
            placeholder="Search tasks..."
            className="w-full basis-full sm:w-52 sm:flex-none"
          />

          <Select value={projectFilter} onValueChange={(next) => void setProjectFilter(next)}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.key} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* View 1: List View */}
      {viewMode === "list" ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <CheckSquareIcon className="size-5 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">
                {scope === "mine" ? "You have no open tasks assigned" : "No matching tasks"}
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                {projects.length === 0
                  ? "Create a project first to organize tasks, Kanban boards, and milestones."
                  : "Switch tabs or create a new task to get work moving."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10" />
                  <TableHead>Task</TableHead>
                  <TableHead className="hidden md:table-cell">Project</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Priority</TableHead>
                  <TableHead className="hidden lg:table-cell">Assignee</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Due</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((task) => {
                  const isDone = task.status === "done";
                  return (
                    <TableRow key={task.id}>
                      <TableCell>
                        <AnimatedCheckbox
                          checked={isDone}
                          disabled={!canEdit || busyId === task.id}
                          onToggle={() => handleToggleDone(task)}
                          ariaLabel={isDone ? `Reopen ${task.key}` : `Complete ${task.key}`}
                        />
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                          className="group flex flex-wrap items-center gap-2"
                        >
                          <span className="font-mono text-xs text-muted-foreground">
                            {task.key}
                          </span>
                          <span
                            className={cn(
                              "text-sm font-medium group-hover:text-brand",
                              isDone && "text-muted-foreground line-through",
                            )}
                          >
                            {task.title}
                          </span>
                          {task.isBlocked ? (
                            <Badge
                              variant="outline"
                              className="h-5 gap-1 border-warning/50 px-1.5 text-[10px] font-normal text-warning"
                            >
                              <LockIcon className="size-2.5" />
                              Blocked
                            </Badge>
                          ) : null}
                        </Link>
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                        <Link
                          href={routes.workspaceProject(workspaceSlug, task.projectId)}
                          className="hover:text-foreground hover:underline"
                        >
                          {task.projectName}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <TaskStatusBadge status={task.status} />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <TaskPriorityBadge priority={task.priority} />
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {task.assignee ? (
                          <div className="flex items-center gap-2">
                            <Avatar className="size-6">
                              <AvatarFallback className="text-[10px]">
                                {getInitials(task.assignee.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="truncate text-xs text-muted-foreground">
                              {task.assignee.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden text-right text-xs text-muted-foreground tabular sm:table-cell">
                        {formatIsoDate(task.dueDate)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : viewMode === "board" ? (
        /* View 2: Grouped Board View (Status or Priority) */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {(boardGroupBy === "status"
            ? BOARD_COLUMNS.map((s) => ({
                id: s,
                label: TASK_STATUS_META[s].label,
                dotClass: TASK_STATUS_META[s].dotClass,
                items: filtered.filter((t) => t.status === s),
              }))
            : TASK_PRIORITY_VALUES.map((p: TaskPriority) => ({
                id: p,
                label: TASK_PRIORITY_META[p].label,
                dotClass:
                  p === "urgent"
                    ? "bg-destructive"
                    : p === "high"
                      ? "bg-warning"
                      : p === "medium"
                        ? "bg-brand"
                        : "bg-muted-foreground/50",
                items: filtered.filter((t) => t.priority === p),
              }))
          ).map((col) => (
            <div
              key={col.id}
              className="flex min-h-[260px] flex-col rounded-xl border bg-muted/25 p-2.5"
            >
              <div className="mb-2.5 flex items-center justify-between px-1">
                <span className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className={cn("size-2 rounded-full", col.dotClass)} />
                  {col.label}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground tabular">
                  {col.items.length}
                </span>
              </div>

              <div className="flex-1 space-y-2">
                {col.items.length === 0 ? (
                  <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">Empty</p>
                ) : (
                  col.items.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-lg border bg-card p-3 transition-colors hover:border-brand/40"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {task.key}
                        </span>
                        {task.isBlocked ? (
                          <LockIcon className="size-3 text-warning" aria-label="Blocked" />
                        ) : null}
                      </div>
                      <Link
                        href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                        className="mt-1 block text-xs leading-snug font-medium hover:text-brand"
                      >
                        {task.title}
                      </Link>
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <span className="truncate">{task.projectName}</span>
                        {task.dueDate ? (
                          <span className="shrink-0 tabular">{formatIsoDate(task.dueDate)}</span>
                        ) : null}
                      </div>
                      {canEdit && boardGroupBy === "status" ? (
                        <div className="mt-2 border-t pt-2">
                          <Select
                            value={task.status}
                            disabled={busyId === task.id}
                            onValueChange={(next) =>
                              handleQuickStatusMove(task, next as TaskStatus)
                            }
                          >
                            <SelectTrigger className="h-6 text-[10px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {BOARD_COLUMNS.map((s) => (
                                <SelectItem key={s} value={s}>
                                  {TASK_STATUS_META[s].label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* View 3: Month Calendar View */
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="text-sm font-semibold">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
              >
                <ChevronLeftIcon />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const t = new Date();
                  setCalYear(t.getUTCFullYear());
                  setCalMonth(t.getUTCMonth());
                }}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="icon-sm"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
              >
                <ChevronRightIcon />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b bg-muted/25 text-center text-[11px] font-medium text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y">
            {calendarCells.map((cell, idx) => {
              const items = cell.iso ? (tasksByDueDate.get(cell.iso) ?? []) : [];
              return (
                <div key={idx} className={cn("min-h-[96px] p-1.5", !cell.iso && "bg-muted/20")}>
                  {cell.day ? (
                    <span className="block text-right font-mono text-[11px] text-muted-foreground tabular">
                      {cell.day}
                    </span>
                  ) : null}
                  <div className="mt-1 space-y-1">
                    {items.slice(0, 3).map((task) => (
                      <Link
                        key={task.id}
                        href={`${routes.workspaceProject(workspaceSlug, task.projectId)}?tab=tasks&task=${task.id}`}
                        className="block truncate rounded border bg-background px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:border-brand/50 hover:text-brand"
                        title={`${task.key}: ${task.title}`}
                      >
                        <span className="mr-1 font-mono text-muted-foreground">{task.key}</span>
                        {task.title}
                      </Link>
                    ))}
                    {items.length > 3 ? (
                      <span className="block px-1 text-[10px] text-muted-foreground">
                        +{items.length - 3} more
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <CreateTaskDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        organizationId={organizationId}
        workspaceSlug={workspaceSlug}
        projects={projects}
        assignees={assignees}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}
