"use client";

import {
  CheckCircle2Icon,
  CircleIcon,
  Link2Icon,
  Loader2Icon,
  LockIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { type TaskPriority, type TaskStatus } from "@/db/schema/tasks";
import {
  addTaskDependencyAction,
  createTaskAction,
  deleteTaskAction,
  removeTaskDependencyAction,
  updateTaskAction,
} from "@/features/tasks/actions";
import { cn } from "@/lib/utils";
import {
  TASK_PRIORITY_META,
  TASK_PRIORITY_VALUES,
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
} from "@/lib/validations/task";
import { type ProjectTaskItem } from "@/server/services/task.service";

import { type TaskAssigneeOption, type TaskMilestoneOption } from "./create-task-dialog";
import { TaskCommentsSection } from "./task-comments-section";

type TaskDetailSheetProps = {
  task: ProjectTaskItem | null;
  allProjectTasks: ProjectTaskItem[];
  organizationId: string;
  workspaceSlug: string;
  assignees: TaskAssigneeOption[];
  milestones: TaskMilestoneOption[];
  canEdit: boolean;
  canDelete: boolean;
  isExternalClient?: boolean;
  onClose: () => void;
};

export function TaskDetailSheet({
  task,
  allProjectTasks,
  organizationId,
  workspaceSlug,
  assignees,
  milestones,
  canEdit,
  canDelete,
  isExternalClient = false,
  onClose,
}: TaskDetailSheetProps) {
  const router = useRouter();
  const [trackedTaskId, setTrackedTaskId] = useState<string | null>(task?.id ?? null);
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [startDate, setStartDate] = useState(task?.startDate ?? "");
  const [dueDate, setDueDate] = useState(task?.dueDate ?? "");
  const [estimateHours, setEstimateHours] = useState(
    task && task.estimatedMinutes !== null
      ? String(Number((task.estimatedMinutes / 60).toFixed(2)))
      : "",
  );
  const [savingText, setSavingText] = useState(false);

  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [busySubtaskId, setBusySubtaskId] = useState<string | null>(null);

  const [selectedBlockerId, setSelectedBlockerId] = useState("");
  const [depPending, setDepPending] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if ((task?.id ?? null) !== trackedTaskId) {
    setTrackedTaskId(task?.id ?? null);
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? "");
      setStartDate(task.startDate ?? "");
      setDueDate(task.dueDate ?? "");
      setEstimateHours(
        task.estimatedMinutes !== null
          ? String(Number((task.estimatedMinutes / 60).toFixed(2)))
          : "",
      );
      setNewSubtaskTitle("");
      setSelectedBlockerId("");
    }
  }

  const availableBlockers = useMemo(() => {
    if (!task) return [];
    const existingIds = new Set(task.blockedBy.map((b) => b.taskId));
    return allProjectTasks.filter((t) => t.id !== task.id && !existingIds.has(t.id));
  }, [allProjectTasks, task]);

  if (!task) {
    return (
      <Sheet open={false} onOpenChange={() => onClose()}>
        <SheetContent className="sm:max-w-[560px]">
          <SheetTitle className="sr-only">Task details</SheetTitle>
        </SheetContent>
      </Sheet>
    );
  }

  const activeTask = task;

  async function patchField(patch: Record<string, unknown>, successMsg?: string) {
    const res = await updateTaskAction(
      { organizationId, taskId: activeTask.id, ...patch },
      workspaceSlug,
    );
    if (!res.ok) {
      toast.error(res.error.message);
      return false;
    }
    if (successMsg) toast.success(successMsg);
    router.refresh();
    return true;
  }

  async function handleSaveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;
    const trimmed = estimateHours.trim();
    const estimatedMinutes = trimmed === "" ? null : Math.round(Number(trimmed) * 60);
    if (estimatedMinutes !== null && (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 0)) {
      toast.error("Enter a valid non-negative hour estimate.");
      return;
    }

    setSavingText(true);
    try {
      await patchField(
        {
          title: title.trim(),
          description,
          startDate: startDate || null,
          dueDate: dueDate || null,
          estimatedMinutes,
        },
        "Task saved",
      );
    } finally {
      setSavingText(false);
    }
  }

  async function handleAddSubtask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newSubtaskTitle.trim();
    if (!trimmed || !canEdit) return;
    setAddingSubtask(true);
    try {
      const res = await createTaskAction(
        {
          organizationId,
          projectId: activeTask.projectId,
          parentTaskId: activeTask.id,
          title: trimmed,
          status: "todo",
          priority: "medium",
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        setNewSubtaskTitle("");
        router.refresh();
      }
    } finally {
      setAddingSubtask(false);
    }
  }

  async function handleToggleSubtask(subtaskId: string, currentStatus: TaskStatus) {
    if (!canEdit) return;
    setBusySubtaskId(subtaskId);
    try {
      const nextStatus: TaskStatus = currentStatus === "done" ? "todo" : "done";
      const res = await updateTaskAction(
        { organizationId, taskId: subtaskId, status: nextStatus },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } finally {
      setBusySubtaskId(null);
    }
  }

  async function handleDeleteSubtask(subtaskId: string) {
    if (!canEdit) return;
    setBusySubtaskId(subtaskId);
    try {
      const res = await deleteTaskAction({ organizationId, taskId: subtaskId }, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } finally {
      setBusySubtaskId(null);
    }
  }

  async function handleAddDependency() {
    if (!selectedBlockerId || !canEdit) return;
    setDepPending(true);
    try {
      const res = await addTaskDependencyAction(
        { organizationId, taskId: activeTask.id, dependsOnTaskId: selectedBlockerId },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        setSelectedBlockerId("");
        toast.success("Dependency linked");
        router.refresh();
      }
    } finally {
      setDepPending(false);
    }
  }

  async function handleRemoveDependency(dependsOnTaskId: string) {
    if (!canEdit) return;
    setDepPending(true);
    try {
      const res = await removeTaskDependencyAction(
        { organizationId, taskId: activeTask.id, dependsOnTaskId },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        toast.success("Dependency removed");
        router.refresh();
      }
    } finally {
      setDepPending(false);
    }
  }

  async function handleDeleteTask() {
    setDeleting(true);
    setDeleteOpen(false);
    try {
      const res = await deleteTaskAction({ organizationId, taskId: activeTask.id }, workspaceSlug);
      if (!res.ok) {
        toast.error(res.error.message);
        setDeleting(false);
      } else {
        toast.success(`Deleted ${activeTask.key}`);
        onClose();
        router.refresh();
      }
    } catch {
      setDeleting(false);
    }
  }

  const completedSubtasks = activeTask.subtasks.filter((s) => s.status === "done").length;

  return (
    <>
      <Sheet open={Boolean(task)} onOpenChange={(open) => !open && onClose()}>
        <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-[560px]">
          <SheetHeader className="border-b pb-3">
            <div className="flex items-center justify-between gap-2 pr-6">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs">
                  {activeTask.key}
                </Badge>
                {activeTask.isBlocked ? (
                  <Badge variant="outline" className="gap-1 border-warning/50 text-warning">
                    <LockIcon className="size-3" />
                    Blocked
                  </Badge>
                ) : null}
              </div>

              {canDelete ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={deleting}
                  onClick={() => setDeleteOpen(true)}
                  aria-label="Delete task"
                >
                  <Trash2Icon className="text-muted-foreground hover:text-destructive" />
                </Button>
              ) : null}
            </div>
            <SheetTitle className="sr-only">{activeTask.title}</SheetTitle>
          </SheetHeader>

          <div className="flex-1 space-y-6 px-4 pb-6">
            {/* Quick properties grid */}
            <div className="grid grid-cols-2 gap-3 rounded-lg border bg-subtle p-3.5">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Status</Label>
                <Select
                  value={activeTask.status}
                  onValueChange={(v) => patchField({ status: v as TaskStatus })}
                  disabled={!canEdit}
                >
                  <SelectTrigger className="h-8 bg-card text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_STATUS_VALUES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {TASK_STATUS_META[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Priority</Label>
                <Select
                  value={activeTask.priority}
                  onValueChange={(v) => patchField({ priority: v as TaskPriority })}
                  disabled={!canEdit}
                >
                  <SelectTrigger className="h-8 bg-card text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_PRIORITY_VALUES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {TASK_PRIORITY_META[p].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Assignee</Label>
                <Select
                  value={activeTask.assignee?.id ?? "__none__"}
                  onValueChange={(v) => patchField({ assigneeId: v === "__none__" ? null : v })}
                  disabled={!canEdit}
                >
                  <SelectTrigger className="h-8 bg-card text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Unassigned</SelectItem>
                    {assignees.map((a) => (
                      <SelectItem key={a.userId} value={a.userId}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Milestone</Label>
                <Select
                  value={activeTask.milestoneId ?? "__none__"}
                  onValueChange={(v) => patchField({ milestoneId: v === "__none__" ? null : v })}
                  disabled={!canEdit}
                >
                  <SelectTrigger className="h-8 bg-card text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No milestone</SelectItem>
                    {milestones.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Title, description & dates */}
            <form onSubmit={handleSaveDetails} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="detail-title">Title</Label>
                <Input
                  id="detail-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={!canEdit || savingText}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="detail-desc">Description</Label>
                <Textarea
                  id="detail-desc"
                  rows={4}
                  placeholder="Add scope, acceptance criteria, or notes..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={!canEdit || savingText}
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="detail-start" className="text-xs">
                    Start date
                  </Label>
                  <Input
                    id="detail-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    disabled={!canEdit || savingText}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="detail-due" className="text-xs">
                    Due date
                  </Label>
                  <Input
                    id="detail-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    disabled={!canEdit || savingText}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="detail-est" className="text-xs">
                    Est. (hrs)
                  </Label>
                  <Input
                    id="detail-est"
                    type="number"
                    min="0"
                    step="0.5"
                    placeholder="—"
                    value={estimateHours}
                    onChange={(e) => setEstimateHours(e.target.value)}
                    disabled={!canEdit || savingText}
                    className="h-8 text-xs tabular"
                  />
                </div>
              </div>

              {canEdit ? (
                <div className="flex justify-end">
                  <Button type="submit" size="sm" variant="outline" disabled={savingText}>
                    {savingText ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
                    Save details
                  </Button>
                </div>
              ) : null}
            </form>

            {/* Subtasks */}
            <section className="space-y-3 border-t pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Subtasks
                </h3>
                <span className="text-xs text-muted-foreground tabular">
                  {completedSubtasks}/{activeTask.subtasks.length} done
                </span>
              </div>

              {activeTask.subtasks.length > 0 ? (
                <ul className="divide-y rounded-lg border bg-card">
                  {activeTask.subtasks.map((sub) => {
                    const done = sub.status === "done";
                    const busy = busySubtaskId === sub.id;
                    return (
                      <li key={sub.id} className="flex items-center gap-2.5 px-3 py-2">
                        <button
                          type="button"
                          disabled={!canEdit || busy}
                          onClick={() => handleToggleSubtask(sub.id, sub.status)}
                          className="shrink-0 text-muted-foreground hover:text-foreground disabled:opacity-50"
                          aria-label={done ? "Mark incomplete" : "Mark complete"}
                        >
                          {done ? (
                            <CheckCircle2Icon className="size-4 text-success" />
                          ) : (
                            <CircleIcon className="size-4" />
                          )}
                        </button>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {sub.key}
                        </span>
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-sm",
                            done && "text-muted-foreground line-through",
                          )}
                        >
                          {sub.title}
                        </span>
                        {canEdit ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteSubtask(sub.id)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Delete subtask ${sub.title}`}
                          >
                            <XIcon className="size-3.5" />
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">No subtasks yet.</p>
              )}

              {canEdit ? (
                <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                  <Input
                    value={newSubtaskTitle}
                    onChange={(e) => setNewSubtaskTitle(e.target.value)}
                    placeholder="Add a subtask..."
                    className="h-8 text-xs"
                    disabled={addingSubtask}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={addingSubtask || !newSubtaskTitle.trim()}
                  >
                    {addingSubtask ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
                    Add
                  </Button>
                </form>
              ) : null}
            </section>

            {/* Dependencies */}
            <section className="space-y-3 border-t pt-5">
              <div className="flex items-center gap-1.5">
                <Link2Icon className="size-3.5 text-muted-foreground" />
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  Dependencies
                </h3>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-foreground">Blocked by</p>
                {activeTask.blockedBy.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No blocking prerequisites.</p>
                ) : (
                  <ul className="divide-y rounded-lg border bg-card">
                    {activeTask.blockedBy.map((dep) => (
                      <li
                        key={dep.dependencyId}
                        className="flex items-center gap-2 px-3 py-2 text-xs"
                      >
                        {dep.status === "done" ? (
                          <CheckCircle2Icon className="size-3.5 shrink-0 text-success" />
                        ) : (
                          <LockIcon className="size-3.5 shrink-0 text-warning" />
                        )}
                        <span className="font-mono text-muted-foreground">{dep.key}</span>
                        <span className="min-w-0 flex-1 truncate">{dep.title}</span>
                        {canEdit ? (
                          <button
                            type="button"
                            disabled={depPending}
                            onClick={() => handleRemoveDependency(dep.taskId)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Remove blocker ${dep.key}`}
                          >
                            <XIcon className="size-3.5" />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}

                {canEdit && availableBlockers.length > 0 ? (
                  <div className="flex items-center gap-2 pt-1">
                    <Select
                      value={selectedBlockerId}
                      onValueChange={setSelectedBlockerId}
                      disabled={depPending}
                    >
                      <SelectTrigger className="h-8 flex-1 text-xs">
                        <SelectValue placeholder="Add blocking prerequisite..." />
                      </SelectTrigger>
                      <SelectContent>
                        {availableBlockers.map((candidate) => (
                          <SelectItem key={candidate.id} value={candidate.id}>
                            {candidate.key} · {candidate.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!selectedBlockerId || depPending}
                      onClick={handleAddDependency}
                    >
                      Link
                    </Button>
                  </div>
                ) : null}
              </div>

              {activeTask.blocks.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-foreground">Blocks</p>
                  <ul className="divide-y rounded-lg border bg-card">
                    {activeTask.blocks.map((dep) => (
                      <li
                        key={dep.dependencyId}
                        className="flex items-center gap-2 px-3 py-2 text-xs"
                      >
                        <span className="font-mono text-muted-foreground">{dep.key}</span>
                        <span className="min-w-0 flex-1 truncate">{dep.title}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {TASK_STATUS_META[dep.status].label}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* Threaded Discussion (Internal Notes vs Client-Shared Replies) */}
            <TaskCommentsSection
              key={activeTask.id}
              organizationId={organizationId}
              workspaceSlug={workspaceSlug}
              taskId={activeTask.id}
              isExternalClient={isExternalClient}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {activeTask.key}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes &ldquo;{activeTask.title}&rdquo; along with its subtasks and
              dependency links.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDeleteTask}>
              Delete task
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
