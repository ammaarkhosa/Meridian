"use client";

import {
  AlertCircleIcon,
  CalendarRangeIcon,
  FlagIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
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
import { type MilestoneStatus } from "@/db/schema/tasks";
import {
  createMilestoneAction,
  deleteMilestoneAction,
  updateMilestoneAction,
} from "@/features/tasks/actions";
import { formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  createMilestoneSchema,
  MILESTONE_STATUS_META,
  MILESTONE_STATUS_VALUES,
} from "@/lib/validations/task";
import { type ProjectMilestoneItem } from "@/server/services/milestone.service";

import { MilestoneStatusBadge } from "./task-badges";

type ProjectMilestonesViewProps = {
  organizationId: string;
  projectId: string;
  workspaceSlug: string;
  projectStartDate: string | null;
  projectTargetDate: string | null;
  milestones: ProjectMilestoneItem[];
  canManage: boolean;
};

function parseUtcDay(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function ProjectMilestonesView({
  organizationId,
  projectId,
  workspaceSlug,
  projectStartDate,
  projectTargetDate,
  milestones,
  canManage,
}: ProjectMilestonesViewProps) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<MilestoneStatus>("planned");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ProjectMilestoneItem | null>(null);

  const timelineWindow = useMemo(() => {
    const timestamps: number[] = [];
    if (projectStartDate) timestamps.push(parseUtcDay(projectStartDate));
    if (projectTargetDate) timestamps.push(parseUtcDay(projectTargetDate));
    for (const ms of milestones) {
      if (ms.startDate) timestamps.push(parseUtcDay(ms.startDate));
      if (ms.dueDate) timestamps.push(parseUtcDay(ms.dueDate));
    }
    if (timestamps.length < 2) return null;
    const min = Math.min(...timestamps);
    const max = Math.max(...timestamps);
    if (max <= min) return null;
    return { min, max, span: max - min };
  }, [milestones, projectStartDate, projectTargetDate]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = createMilestoneSchema.safeParse({
      organizationId,
      projectId,
      name,
      description,
      status,
      startDate: startDate || null,
      dueDate: dueDate || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check milestone details.");
      return;
    }

    setPending(true);
    try {
      const res = await createMilestoneAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setError(res.error.message);
        setPending(false);
        return;
      }

      toast.success(`Added milestone "${res.data.name}"`);
      setName("");
      setDescription("");
      setStartDate("");
      setDueDate("");
      setStatus("planned");
      setCreateOpen(false);
      setPending(false);
      router.refresh();
    } catch {
      setError("Could not create milestone.");
      setPending(false);
    }
  }

  async function handleStatusChange(ms: ProjectMilestoneItem, nextStatus: MilestoneStatus) {
    if (ms.status === nextStatus) return;
    setBusyId(ms.id);
    try {
      const res = await updateMilestoneAction(
        { organizationId, milestoneId: ms.id, status: nextStatus },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!toDelete) return;
    const target = toDelete;
    setToDelete(null);
    setBusyId(target.id);
    try {
      const res = await deleteMilestoneAction(
        { organizationId, milestoneId: target.id },
        workspaceSlug,
      );
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success(`Deleted milestone "${target.name}"`);
        router.refresh();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold">Timeline &amp; Milestones</h2>
          <p className="text-xs text-muted-foreground">
            Track major delivery phases, target dates, and roll-up completion from linked tasks.
          </p>
        </div>

        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon />
            New milestone
          </Button>
        ) : null}
      </div>

      {/* Visual timeline bar */}
      {timelineWindow && milestones.some((m) => m.startDate || m.dueDate) ? (
        <section className="rounded-xl border bg-card p-5">
          <div className="mb-4 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <CalendarRangeIcon className="size-3.5 text-muted-foreground" />
              Schedule timeline
            </span>
            <span className="tabular">
              {new Intl.DateTimeFormat("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(timelineWindow.min))}{" "}
              →{" "}
              {new Intl.DateTimeFormat("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(timelineWindow.max))}
            </span>
          </div>

          <div className="space-y-3">
            {milestones.map((ms) => {
              const startTs = ms.startDate
                ? parseUtcDay(ms.startDate)
                : ms.dueDate
                  ? parseUtcDay(ms.dueDate)
                  : timelineWindow.min;
              const endTs = ms.dueDate ? parseUtcDay(ms.dueDate) : startTs;
              const leftPct = Math.max(
                0,
                Math.min(96, ((startTs - timelineWindow.min) / timelineWindow.span) * 100),
              );
              const rawWidth = ((Math.max(endTs, startTs) - startTs) / timelineWindow.span) * 100;
              const widthPct = Math.max(4, Math.min(100 - leftPct, rawWidth));

              return (
                <div key={ms.id} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 truncate text-xs font-medium sm:col-span-3">
                    {ms.name}
                  </div>
                  <div className="relative col-span-8 h-6 rounded-md bg-muted/60 sm:col-span-9">
                    <div
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={cn(
                        "absolute top-1 bottom-1 rounded-xs transition-all",
                        ms.status === "completed"
                          ? "bg-success/80"
                          : ms.status === "missed"
                            ? "bg-destructive/80"
                            : ms.status === "in_progress"
                              ? "bg-brand/85"
                              : "bg-foreground/30",
                      )}
                      title={`${ms.name}: ${formatIsoDate(ms.startDate)} → ${formatIsoDate(ms.dueDate)} (${ms.progressPercent}%)`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Milestones cards */}
      {milestones.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-14 text-center">
          <FlagIcon className="size-5 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No milestones defined</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Break this project into phases or client deliverables and link tasks to track live
            completion.
          </p>
          {canManage ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              onClick={() => setCreateOpen(true)}
            >
              <PlusIcon />
              Add first milestone
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {milestones.map((ms) => {
            const busy = busyId === ms.id;
            return (
              <div key={ms.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">{ms.name}</h3>
                    {!canManage ? <MilestoneStatusBadge status={ms.status} /> : null}
                  </div>
                  {ms.description ? (
                    <p className="text-xs text-muted-foreground">{ms.description}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular">
                    <span>
                      {ms.startDate ? `${formatIsoDate(ms.startDate)} → ` : "Due "}
                      {formatIsoDate(ms.dueDate)}
                    </span>
                    <span>·</span>
                    <span>
                      {ms.completedTasks}/{ms.totalTasks} tasks complete
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2.5">
                    <div className="h-1.5 max-w-xs flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        style={{ width: `${ms.progressPercent}%` }}
                        className={cn(
                          "h-full rounded-full transition-all",
                          ms.status === "completed" ? "bg-success" : "bg-brand",
                        )}
                      />
                    </div>
                    <span className="text-xs font-medium text-muted-foreground tabular">
                      {ms.progressPercent}%
                    </span>
                  </div>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-2">
                    <Select
                      value={ms.status}
                      onValueChange={(v) => handleStatusChange(ms, v as MilestoneStatus)}
                      disabled={busy}
                    >
                      <SelectTrigger className="h-8 w-32 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {MILESTONE_STATUS_VALUES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {MILESTONE_STATUS_META[s].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy}
                      onClick={() => setToDelete(ms)}
                      aria-label={`Delete milestone ${ms.name}`}
                    >
                      {busy ? (
                        <Loader2Icon className="animate-spin" />
                      ) : (
                        <Trash2Icon className="text-muted-foreground hover:text-destructive" />
                      )}
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Milestone Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>New milestone</DialogTitle>
            <DialogDescription>
              Define a key delivery checkpoint and schedule dates.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="ms-name">Milestone name</Label>
              <Input
                id="ms-name"
                placeholder="Phase 1: Discovery & Architecture Sign-off"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={pending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ms-desc">Description</Label>
              <Textarea
                id="ms-desc"
                rows={2}
                placeholder="Deliverables expected at this checkpoint..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={pending}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ms-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as MilestoneStatus)}
                  disabled={pending}
                >
                  <SelectTrigger id="ms-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MILESTONE_STATUS_VALUES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {MILESTONE_STATUS_META[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-start">Start date</Label>
                <Input
                  id="ms-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  disabled={pending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ms-due">Due date</Label>
                <Input
                  id="ms-due"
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
                onClick={() => setCreateOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
                Add milestone
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(toDelete)} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete milestone &ldquo;{toDelete?.name}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              Linked tasks will remain in the project but will no longer be assigned to this
              milestone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirmDelete}>
              Delete milestone
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
