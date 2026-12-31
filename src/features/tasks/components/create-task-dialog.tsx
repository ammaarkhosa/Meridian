"use client";

import { AlertCircleIcon, Loader2Icon, PlusIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { type TaskPriority, type TaskStatus } from "@/db/schema/tasks";
import { createTaskAction } from "@/features/tasks/actions";
import { useSubmission } from "@/lib/use-submission";
import {
  createTaskSchema,
  TASK_PRIORITY_META,
  TASK_PRIORITY_VALUES,
  TASK_STATUS_META,
  TASK_STATUS_VALUES,
} from "@/lib/validations/task";

export type TaskProjectOption = { id: string; key: string; name: string };
export type TaskAssigneeOption = { userId: string; name: string };
export type TaskMilestoneOption = { id: string; name: string };

type CreateTaskDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  workspaceSlug: string;
  fixedProjectId?: string;
  projects?: TaskProjectOption[];
  assignees: TaskAssigneeOption[];
  milestones?: TaskMilestoneOption[];
  defaultStatus?: TaskStatus;
  onCreated?: (task: { id: string; key: string; title: string }) => void;
};

export function CreateTaskDialog({
  open,
  onOpenChange,
  organizationId,
  workspaceSlug,
  fixedProjectId,
  projects = [],
  assignees,
  milestones = [],
  defaultStatus = "todo",
  onCreated,
}: CreateTaskDialogProps) {
  const [projectId, setProjectId] = useState(fixedProjectId ?? projects[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeId, setAssigneeId] = useState("__none__");
  const [milestoneId, setMilestoneId] = useState("__none__");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [estimateHours, setEstimateHours] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { pending, begin, finish } = useSubmission(setError);

  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  const currentOpenKey = open ? `${defaultStatus}:${fixedProjectId ?? ""}` : null;
  if (currentOpenKey !== prevOpenKey) {
    setPrevOpenKey(currentOpenKey);
    if (open) {
      setStatus(defaultStatus);
      setProjectId(fixedProjectId ?? projects[0]?.id ?? "");
      setError(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEst = estimateHours.trim();
    const estimatedMinutes = trimmedEst === "" ? null : Math.round(Number(trimmedEst) * 60);
    if (estimatedMinutes !== null && (!Number.isFinite(estimatedMinutes) || estimatedMinutes < 0)) {
      setError("Enter a valid non-negative hour estimate.");
      return;
    }

    const parsed = createTaskSchema.safeParse({
      organizationId,
      projectId: fixedProjectId ?? projectId,
      milestoneId: milestoneId === "__none__" ? null : milestoneId,
      title,
      description,
      status,
      priority,
      assigneeId: assigneeId === "__none__" ? null : assigneeId,
      startDate: startDate || null,
      dueDate: dueDate || null,
      estimatedMinutes,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please review the fields.");
      return;
    }

    if (!begin()) return;
    try {
      const res = await createTaskAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setError(res.error.message);
        finish();
        return;
      }

      toast.success(`Created ${res.data.key}`);
      setTitle("");
      setDescription("");
      setStartDate("");
      setDueDate("");
      setEstimateHours("");
      setMilestoneId("__none__");
      setAssigneeId("__none__");
      finish();
      onOpenChange(false);
      onCreated?.(res.data);
    } catch {
      setError("Could not confirm creation. Check the task list before trying again.");
      finish();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>
            Create a trackable deliverable with priority, owner, milestone, and schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          {!fixedProjectId ? (
            <div className="space-y-1.5">
              <Label htmlFor="task-project">Project</Label>
              <Select value={projectId} onValueChange={setProjectId} disabled={pending}>
                <SelectTrigger id="task-project" className="w-full">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.key} · {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              maxLength={200}
              placeholder="Finalize Q2 discovery architecture brief"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={pending}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Description</Label>
            <Textarea
              id="task-desc"
              maxLength={8000}
              rows={3}
              placeholder="Acceptance criteria, links, or implementation context..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={pending}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-status">Status</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as TaskStatus)}
                disabled={pending}
              >
                <SelectTrigger id="task-status" className="w-full">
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

            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <Select
                value={priority}
                onValueChange={(v) => setPriority(v as TaskPriority)}
                disabled={pending}
              >
                <SelectTrigger id="task-priority" className="w-full">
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

            <div className="space-y-1.5">
              <Label htmlFor="task-assignee">Assignee</Label>
              <Select value={assigneeId} onValueChange={setAssigneeId} disabled={pending}>
                <SelectTrigger id="task-assignee" className="w-full">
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

            {milestones.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="task-milestone">Milestone</Label>
                <Select value={milestoneId} onValueChange={setMilestoneId} disabled={pending}>
                  <SelectTrigger id="task-milestone" className="w-full">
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
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="task-est">Estimate (hours)</Label>
                <Input
                  id="task-est"
                  type="number"
                  min="0"
                  step="0.5"
                  placeholder="4"
                  value={estimateHours}
                  onChange={(e) => setEstimateHours(e.target.value)}
                  disabled={pending}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="task-start">Start date</Label>
              <Input
                id="task-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                disabled={pending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-due">Due date</Label>
              <Input
                id="task-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={pending}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
              Create task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
