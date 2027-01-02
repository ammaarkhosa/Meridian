"use client";

import {
  CalendarIcon,
  CheckSquareIcon,
  LockIcon,
  MoreHorizontalIcon,
  PlusIcon,
} from "lucide-react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { type DragEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { transitions } from "@/components/motion/tokens";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type TaskStatus } from "@/db/schema/tasks";
import { moveTaskAction } from "@/features/tasks/actions";
import { formatIsoDate, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BOARD_COLUMNS, TASK_STATUS_META } from "@/lib/validations/task";
import { type ProjectTaskItem } from "@/server/services/task.service";

import { TaskPriorityBadge } from "./task-badges";

type ProjectBoardProps = {
  organizationId: string;
  workspaceSlug: string;
  tasks: ProjectTaskItem[];
  canEdit: boolean;
  onSelectTask: (taskId: string) => void;
  onQuickCreate: (status: TaskStatus) => void;
};

export function ProjectBoard({
  organizationId,
  workspaceSlug,
  tasks,
  canEdit,
  onSelectTask,
  onQuickCreate,
}: ProjectBoardProps) {
  const router = useRouter();
  const moving = useRef(new Set<string>());
  const [pendingMoves, setPendingMoves] = useState<Record<string, TaskStatus>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropColumn, setDropColumn] = useState<TaskStatus | null>(null);

  const optimisticTasks = useMemo(
    () =>
      tasks.map((t) => {
        const nextStatus = pendingMoves[t.id];
        return nextStatus ? { ...t, status: nextStatus } : t;
      }),
    [pendingMoves, tasks],
  );

  async function moveToStatus(taskId: string, targetStatus: TaskStatus) {
    const current = optimisticTasks.find((t) => t.id === taskId);
    if (!canEdit || !current || current.status === targetStatus || moving.current.has(taskId))
      return;
    moving.current.add(taskId);
    setPendingMoves((prev) => ({ ...prev, [taskId]: targetStatus }));
    try {
      const res = await moveTaskAction(
        { organizationId, taskId, status: targetStatus },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } catch {
      toast.error("Could not confirm the move. Check your connection and refresh the board.");
    } finally {
      moving.current.delete(taskId);
      setPendingMoves((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, taskId: string) {
    if (!canEdit || moving.current.has(taskId)) return;
    setDraggingId(taskId);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", taskId);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, column: TaskStatus) {
    if (!canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dropColumn !== column) setDropColumn(column);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, column: TaskStatus) {
    event.preventDefault();
    const taskId = draggingId;
    setDraggingId(null);
    setDropColumn(null);
    if (taskId && canEdit) {
      void moveToStatus(taskId, column);
    }
  }

  return (
    <div className="flex gap-3.5 overflow-x-auto pb-4">
      {BOARD_COLUMNS.map((column) => {
        const meta = TASK_STATUS_META[column];
        const columnTasks = optimisticTasks.filter((t) => t.status === column);
        const isOver = dropColumn === column;

        return (
          <div
            key={column}
            onDragOver={(e) => handleDragOver(e, column)}
            onDragLeave={() => setDropColumn((curr) => (curr === column ? null : curr))}
            onDrop={(e) => handleDrop(e, column)}
            className={cn(
              "flex min-h-[420px] w-[272px] shrink-0 flex-col rounded-xl border bg-subtle/70 transition-colors",
              isOver && "border-brand/50 bg-brand/5",
            )}
          >
            {/* Column header */}
            <div className="flex items-center justify-between px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span aria-hidden="true" className={cn("size-2 rounded-full", meta.dotClass)} />
                <span className="text-xs font-semibold text-foreground">{meta.label}</span>
                <span className="text-xs text-muted-foreground tabular">{columnTasks.length}</span>
              </div>
              {canEdit ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onQuickCreate(column)}
                  aria-label={`Add task to ${meta.label}`}
                >
                  <PlusIcon />
                </Button>
              ) : null}
            </div>

            {/* Cards */}
            <div className="flex flex-1 flex-col gap-2 px-2 pb-2">
              {columnTasks.map((task) => {
                const completedSubs = task.subtasks.filter((s) => s.status === "done").length;

                return (
                  <m.div
                    key={task.id}
                    layout
                    transition={transitions.spring}
                    className={cn(
                      "group rounded-lg border bg-card p-3 shadow-2xs transition-colors hover:border-brand/40",
                      canEdit && "cursor-grab active:cursor-grabbing",
                      draggingId === task.id && "opacity-50",
                    )}
                  >
                    <div
                      aria-busy={!!pendingMoves[task.id]}
                      draggable={canEdit && !pendingMoves[task.id]}
                      onDragStart={(e) => handleDragStart(e, task.id)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDropColumn(null);
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {task.key}
                          </span>
                          <TaskPriorityBadge priority={task.priority} compact />
                        </div>

                        {canEdit ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-muted hover:text-foreground focus:opacity-100"
                                aria-label={`Move ${task.key}`}
                              >
                                <MoreHorizontalIcon className="size-3.5" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuLabel className="text-[11px] text-muted-foreground">
                                Move to
                              </DropdownMenuLabel>
                              {BOARD_COLUMNS.filter((c) => c !== task.status).map((target) => (
                                <DropdownMenuItem
                                  key={target}
                                  disabled={!!pendingMoves[task.id]}
                                  onSelect={() => moveToStatus(task.id, target)}
                                >
                                  {TASK_STATUS_META[target].label}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectTask(task.id)}
                        className="mt-1.5 block w-full text-left text-[13px] leading-snug font-medium text-foreground hover:text-brand"
                      >
                        {task.title}
                      </button>

                      {/* Metadata chips */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {task.isBlocked ? (
                          <Badge
                            variant="outline"
                            className="h-5 gap-1 border-warning/50 px-1.5 text-[10px] font-normal text-warning"
                          >
                            <LockIcon className="size-2.5" />
                            Blocked
                          </Badge>
                        ) : null}
                        {task.milestoneName ? (
                          <Badge
                            variant="secondary"
                            className="h-5 max-w-[140px] truncate px-1.5 text-[10px] font-normal"
                          >
                            {task.milestoneName}
                          </Badge>
                        ) : null}
                      </div>

                      {/* Card footer */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-2.5">
                          {task.subtasks.length > 0 ? (
                            <span className="inline-flex items-center gap-1 tabular">
                              <CheckSquareIcon className="size-3" />
                              {completedSubs}/{task.subtasks.length}
                            </span>
                          ) : null}
                          {task.dueDate ? (
                            <span className="inline-flex items-center gap-1 tabular">
                              <CalendarIcon className="size-3" />
                              {formatIsoDate(task.dueDate)}
                            </span>
                          ) : null}
                        </div>

                        {task.assignee ? (
                          <Avatar className="size-5" title={task.assignee.name}>
                            <AvatarFallback className="text-[9px] font-medium">
                              {getInitials(task.assignee.name)}
                            </AvatarFallback>
                          </Avatar>
                        ) : null}
                      </div>
                    </div>
                  </m.div>
                );
              })}

              {canEdit ? (
                <button
                  type="button"
                  onClick={() => onQuickCreate(column)}
                  className="mt-1 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                >
                  <PlusIcon className="size-3.5" />
                  Add task
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
