"use client";

import { CheckSquareIcon, LockIcon, PlusIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { AnimatedCheckbox } from "@/components/motion/micro-interactions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type TaskPriority, type TaskStatus } from "@/db/schema/tasks";
import { updateTaskAction } from "@/features/tasks/actions";
import { formatIsoDate, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  TASK_PRIORITY_META,
  TASK_PRIORITY_VALUES,
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
} from "@/lib/validations/task";
import { type ProjectTaskItem } from "@/server/services/task.service";

import { type TaskMilestoneOption } from "./create-task-dialog";
import { TaskPriorityBadge } from "./task-badges";

type ProjectTaskListProps = {
  organizationId: string;
  workspaceSlug: string;
  tasks: ProjectTaskItem[];
  milestones: TaskMilestoneOption[];
  canEdit: boolean;
  onSelectTask: (taskId: string) => void;
  onQuickCreate: (status?: TaskStatus) => void;
};

export function ProjectTaskList({
  organizationId,
  workspaceSlug,
  tasks,
  milestones,
  canEdit,
  onSelectTask,
  onQuickCreate,
}: ProjectTaskListProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"all" | TaskPriority>("all");
  const [milestoneFilter, setMilestoneFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      if (milestoneFilter !== "all") {
        if (milestoneFilter === "__none__" && t.milestoneId !== null) return false;
        if (milestoneFilter !== "__none__" && t.milestoneId !== milestoneFilter) return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.key.toLowerCase().includes(q) ||
        (t.assignee?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [milestoneFilter, priorityFilter, query, tasks]);

  const groups = useMemo(() => {
    return TASK_STATUS_VALUES.map((status) => ({
      status,
      items: filtered.filter((t) => t.status === status),
    })).filter((g) => g.items.length > 0);
  }, [filtered]);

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

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter tasks..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Select
            value={priorityFilter}
            onValueChange={(v) => setPriorityFilter(v as "all" | TaskPriority)}
          >
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All priorities</SelectItem>
              {TASK_PRIORITY_VALUES.map((p) => (
                <SelectItem key={p} value={p}>
                  {TASK_PRIORITY_META[p].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {milestones.length > 0 ? (
            <Select value={milestoneFilter} onValueChange={setMilestoneFilter}>
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All milestones</SelectItem>
                <SelectItem value="__none__">Unassigned</SelectItem>
                {milestones.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>

        {canEdit ? (
          <Button size="sm" onClick={() => onQuickCreate("todo")}>
            <PlusIcon />
            New task
          </Button>
        ) : null}
      </div>

      {/* Grouped list */}
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-14 text-center">
          <CheckSquareIcon className="size-5 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No tasks yet</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Break down deliverables into tasks, assign owners, and track progress across list and
            board views.
          </p>
          {canEdit ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => onQuickCreate("todo")}
            >
              <PlusIcon />
              Create first task
            </Button>
          ) : null}
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          No tasks match the current filters.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const meta = TASK_STATUS_META[group.status];
            return (
              <div key={group.status} className="overflow-hidden rounded-xl border bg-card">
                <div className="flex items-center justify-between border-b bg-subtle/60 px-4 py-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className={cn("size-2 rounded-full", meta.dotClass)} />
                    <span className="text-xs font-semibold">{meta.label}</span>
                    <span className="text-xs text-muted-foreground tabular">
                      {group.items.length}
                    </span>
                  </div>
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => onQuickCreate(group.status)}
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={`Add task in ${meta.label}`}
                    >
                      <PlusIcon className="size-3.5" />
                    </button>
                  ) : null}
                </div>

                <ul className="divide-y">
                  {group.items.map((task) => {
                    const isDone = task.status === "done";
                    const completedSubs = task.subtasks.filter((s) => s.status === "done").length;

                    return (
                      <li
                        key={task.id}
                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/35"
                      >
                        <AnimatedCheckbox
                          checked={isDone}
                          disabled={!canEdit || busyId === task.id}
                          onToggle={() => handleToggleDone(task)}
                          ariaLabel={isDone ? `Reopen ${task.key}` : `Complete ${task.key}`}
                        />

                        <TaskPriorityBadge priority={task.priority} compact />

                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {task.key}
                        </span>

                        <button
                          type="button"
                          onClick={() => onSelectTask(task.id)}
                          className={cn(
                            "min-w-0 flex-1 truncate text-left text-sm font-medium hover:text-brand",
                            isDone && "text-muted-foreground line-through",
                          )}
                        >
                          {task.title}
                        </button>

                        <div className="hidden items-center gap-2 sm:flex">
                          {task.isBlocked ? (
                            <Badge
                              variant="outline"
                              className="h-5 gap-1 border-warning/50 px-1.5 text-[10px] font-normal text-warning"
                            >
                              <LockIcon className="size-2.5" />
                              Blocked
                            </Badge>
                          ) : null}

                          {task.subtasks.length > 0 ? (
                            <span className="text-xs text-muted-foreground tabular">
                              {completedSubs}/{task.subtasks.length}
                            </span>
                          ) : null}

                          {task.milestoneName ? (
                            <Badge
                              variant="secondary"
                              className="max-w-[130px] truncate text-[11px] font-normal"
                            >
                              {task.milestoneName}
                            </Badge>
                          ) : null}

                          {task.dueDate ? (
                            <span className="text-xs text-muted-foreground tabular">
                              {formatIsoDate(task.dueDate)}
                            </span>
                          ) : null}

                          {task.assignee ? (
                            <Avatar className="size-6" title={task.assignee.name}>
                              <AvatarFallback className="text-[10px]">
                                {getInitials(task.assignee.name)}
                              </AvatarFallback>
                            </Avatar>
                          ) : (
                            <span className="size-6" />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
