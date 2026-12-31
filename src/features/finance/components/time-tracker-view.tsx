"use client";
import { z } from "zod";
import { recordIdSchema } from "@/lib/validations/common";
import { useSubmission } from "@/lib/use-submission";

import {
  AlertCircleIcon,
  CheckIcon,
  ClockIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  SquareIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/config/site";
import {
  createTimeEntryAction,
  deleteTimeEntryAction,
  reviewTimeEntryAction,
} from "@/features/finance/actions";
import { formatDuration, formatIsoDate, formatMoney, getTodayIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createTimeEntrySchema, TIME_STATUS_META } from "@/lib/validations/finance";
import { type TimeEntryListItem } from "@/server/services/finance.service";

export type FinanceProjectOption = { id: string; key: string; name: string; currency: string };
export type FinanceTaskOption = { id: string; projectId: string; key: string; title: string };

type TimerStorageState = {
  running: boolean;
  startedAtMs: number | null;
  accumulatedSec: number;
  projectId: string;
  taskId: string;
  description: string;
  billable: boolean;
};

type TimeTrackerViewProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  currentUserId: string;
  canApprove: boolean;
  canViewAll: boolean;
  entries: TimeEntryListItem[];
  projects: FinanceProjectOption[];
  tasks: FinanceTaskOption[];
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

const storedTimer = z.object({
  running: z.boolean(),
  startedAtMs: z.number().int().nonnegative().nullable(),
  accumulatedSec: z.number().int().nonnegative(),
  projectId: recordIdSchema,
  taskId: recordIdSchema,
  description: z.string().max(500),
  billable: z.boolean(),
});

function emptyTimer(projectId: string): TimerStorageState {
  return {
    running: false,
    startedAtMs: null,
    accumulatedSec: 0,
    projectId,
    taskId: "__none__",
    description: "",
    billable: true,
  };
}

function loadTimer(
  storageKey: string,
  projects: FinanceProjectOption[],
  tasks: FinanceTaskOption[],
) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw || raw.length > 8192) return null;
    const result = storedTimer.safeParse(JSON.parse(raw));
    if (!result.success) return null;
    const t = result.data;
    if (t.running && (!t.startedAtMs || t.startedAtMs > Date.now())) return null;
    // Keep a scoped draft until the user can reassign it, even when a project disappears.
    if (!projects.some((p) => p.id === t.projectId)) return t;
    if (!tasks.some((task) => task.id === t.taskId && task.projectId === t.projectId))
      t.taskId = "__none__";
    return t;
  } catch {
    return null;
  }
}

export function TimeTrackerView({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  currentUserId,
  canApprove,
  canViewAll,
  entries,
  projects,
  tasks,
}: TimeTrackerViewProps) {
  const router = useRouter();
  const storageKey = JSON.stringify(["meridian_timer", organizationId, currentUserId]);
  const defaultProjectId = projects[0]?.id ?? "";

  const [timer, setTimer] = useState(() => emptyTimer(defaultProjectId));
  const [restoredKey, setRestoredKey] = useState("");
  const [tickNow, setTickNow] = useState(0);
  const {
    pending: savingTimer,
    begin: beginSave,
    finish: finishSave,
  } = useSubmission((message) => toast.error(message));

  useEffect(() => {
    if (restoredKey === storageKey) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setTickNow(Date.now());
      setTimer(loadTimer(storageKey, projects, tasks) ?? emptyTimer(defaultProjectId));
      setRestoredKey(storageKey);
    });
    return () => {
      cancelled = true;
    };
  }, [restoredKey, storageKey, projects, tasks, defaultProjectId]);

  const [scope, setScope] = useState<"mine" | "all" | "pending">(canViewAll ? "all" : "mine");
  const [projectFilter, setProjectFilter] = useState("all");
  const [busyEntryId, setBusyEntryId] = useState<string | null>(null);

  // Manual entry dialog
  const [manualOpen, setManualOpen] = useState(false);
  const [mProjectId, setMProjectId] = useState(defaultProjectId);
  const [mTaskId, setMTaskId] = useState("__none__");
  const [mDate, setMDate] = useState(() => getTodayIsoDate());
  const [mHours, setMHours] = useState("1");
  const [mMinutes, setMMinutes] = useState("0");
  const [mBillable, setMBillable] = useState(true);
  const [mDescription, setMDescription] = useState("");
  const [mError, setMError] = useState<string | null>(null);
  const [mPending, setMPending] = useState(false);

  useEffect(() => {
    if (restoredKey !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(timer));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, timer, restoredKey]);

  useEffect(() => {
    if (!timer.running) return;
    const interval = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [timer.running]);

  const elapsedSeconds =
    timer.accumulatedSec +
    (timer.running && timer.startedAtMs
      ? Math.max(0, Math.floor((tickNow - timer.startedAtMs) / 1000))
      : 0);

  const missingProject =
    Boolean(timer.projectId) && !projects.some((p) => p.id === timer.projectId);

  const timerProjectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === timer.projectId),
    [tasks, timer.projectId],
  );

  const manualProjectTasks = useMemo(
    () => tasks.filter((t) => t.projectId === mProjectId),
    [tasks, mProjectId],
  );

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (scope === "mine" && e.userId !== currentUserId) return false;
      if (scope === "pending" && e.status !== "submitted") return false;
      if (projectFilter !== "all" && e.projectId !== projectFilter) return false;
      return true;
    });
  }, [currentUserId, entries, projectFilter, scope]);

  const stats = useMemo(() => {
    const valid = filteredEntries.filter((e) => e.status !== "rejected");
    const totalMinutes = valid.reduce((sum, e) => sum + e.durationMinutes, 0);
    const billableMinutes = valid.reduce((sum, e) => sum + (e.billable ? e.durationMinutes : 0), 0);
    const pendingCount = entries.filter((e) => e.status === "submitted").length;
    const billableCents = valid.reduce((sum, e) => sum + e.billableAmountCents, 0);
    const billablePct = totalMinutes > 0 ? Math.round((billableMinutes / totalMinutes) * 100) : 0;
    return { totalMinutes, billableMinutes, billablePct, pendingCount, billableCents };
  }, [entries, filteredEntries]);

  function handleStartPauseTimer() {
    if (!timer.running && (!timer.projectId || missingProject)) {
      toast.error("Select a project before starting the timer.");
      return;
    }
    const now = Date.now();
    setTickNow(now);
    if (timer.running) {
      const added = timer.startedAtMs
        ? Math.max(0, Math.floor((now - timer.startedAtMs) / 1000))
        : 0;
      setTimer((prev) => ({
        ...prev,
        running: false,
        startedAtMs: null,
        accumulatedSec: prev.accumulatedSec + added,
      }));
    } else {
      setTimer((prev) => ({
        ...prev,
        running: true,
        startedAtMs: now,
      }));
    }
  }

  function handleResetTimer() {
    setTimer((prev) => ({
      ...prev,
      running: false,
      startedAtMs: null,
      accumulatedSec: 0,
      description: "",
    }));
  }

  async function handleStopAndSaveTimer() {
    const minutes = Math.max(1, Math.round(elapsedSeconds / 60));
    if (!timer.projectId || missingProject) {
      toast.error("Select a project first.");
      return;
    }
    const desc = timer.description.trim() || "Tracked work session";
    if (!beginSave()) return;
    try {
      const res = await createTimeEntryAction(
        {
          organizationId,
          projectId: timer.projectId,
          taskId: timer.taskId === "__none__" ? null : timer.taskId,
          entryDate: getTodayIsoDate(),
          durationMinutes: minutes,
          description: desc,
          billable: timer.billable,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Logged ${formatDuration(minutes)}`);
      handleResetTimer();
      router.refresh();
    } catch {
      toast.error("Could not confirm this entry. Check your time log before retrying.");
    } finally {
      finishSave();
    }
  }

  async function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMError(null);

    const hrs = Number(mHours.trim() || "0");
    const mins = Number(mMinutes.trim() || "0");
    if (!Number.isFinite(hrs) || !Number.isFinite(mins) || hrs < 0 || mins < 0) {
      setMError("Enter valid non-negative hours and minutes.");
      return;
    }
    const durationMinutes = Math.round(hrs * 60 + mins);

    const parsed = createTimeEntrySchema.safeParse({
      organizationId,
      projectId: mProjectId,
      taskId: mTaskId === "__none__" ? null : mTaskId,
      entryDate: mDate,
      durationMinutes,
      description: mDescription,
      billable: mBillable,
    });
    if (!parsed.success) {
      setMError(parsed.error.issues[0]?.message ?? "Check your time entry details.");
      return;
    }

    setMPending(true);
    try {
      const res = await createTimeEntryAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setMError(res.error.message);
        setMPending(false);
        return;
      }
      toast.success(`Logged ${formatDuration(durationMinutes)}`);
      setMDescription("");
      setManualOpen(false);
      setMPending(false);
      router.refresh();
    } catch {
      setMError("Unable to save time entry.");
      setMPending(false);
    }
  }

  async function handleReview(entryId: string, decision: "approved" | "rejected") {
    setBusyEntryId(entryId);
    try {
      const res = await reviewTimeEntryAction({ organizationId, entryId, decision }, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success(decision === "approved" ? "Time entry approved" : "Time entry rejected");
        router.refresh();
      }
    } finally {
      setBusyEntryId(null);
    }
  }

  async function handleDelete(entryId: string) {
    setBusyEntryId(entryId);
    try {
      const res = await deleteTimeEntryAction({ organizationId, entryId }, workspaceSlug);
      if (!res.ok) toast.error(res.error.message);
      else {
        toast.success("Time entry deleted");
        router.refresh();
      }
    } finally {
      setBusyEntryId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Time Tracking</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track billable and internal delivery hours with live timers and manager approvals.
          </p>
        </div>

        <Button
          disabled={projects.length === 0}
          onClick={() => {
            setMError(null);
            setMProjectId(defaultProjectId);
            setMTaskId("__none__");
            setManualOpen(true);
          }}
        >
          <PlusIcon />
          Log time
        </Button>
      </div>

      {missingProject && restoredKey === storageKey ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-subtle p-3 text-sm"
        >
          <p className="min-w-0 flex-1 basis-52">
            Your timer’s project is unavailable.{" "}
            {projects.length
              ? "Choose another project to keep the tracked time."
              : "Your timer is saved on this device until a project is available."}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setTimer(emptyTimer(defaultProjectId))}
          >
            Discard timer
          </Button>
        </div>
      ) : null}

      {/* Live Stopwatch Bar */}
      {projects.length > 0 || missingProject ? (
        <section className="rounded-xl border bg-card p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Input
              value={timer.description}
              disabled={savingTimer}
              maxLength={500}
              onChange={(e) => setTimer((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="What are you working on?"
              className="h-9 flex-1 text-sm"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={missingProject ? "" : timer.projectId}
                disabled={!projects.length || savingTimer}
                onValueChange={(v) =>
                  setTimer((prev) => ({ ...prev, projectId: v, taskId: "__none__" }))
                }
              >
                <SelectTrigger className="h-9 w-44 text-xs">
                  <SelectValue placeholder="Project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.key} · {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {timerProjectTasks.length > 0 ? (
                <Select
                  value={timer.taskId}
                  disabled={savingTimer}
                  onValueChange={(v) => setTimer((prev) => ({ ...prev, taskId: v }))}
                >
                  <SelectTrigger className="h-9 w-44 text-xs">
                    <SelectValue placeholder="Task (optional)" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No task</SelectItem>
                    {timerProjectTasks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.key} · {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}

              <button
                type="button"
                disabled={savingTimer}
                onClick={() => setTimer((prev) => ({ ...prev, billable: !prev.billable }))}
                className={cn(
                  "h-9 rounded-md border px-2.5 text-xs font-medium transition-colors",
                  timer.billable
                    ? "border-brand/40 bg-brand/10 text-foreground"
                    : "border-border bg-subtle text-muted-foreground",
                )}
              >
                {timer.billable ? "Billable" : "Non-billable"}
              </button>

              <span className="min-w-[78px] text-center font-mono text-sm font-semibold tabular">
                {formatClock(elapsedSeconds)}
              </span>

              <Button
                type="button"
                size="sm"
                variant={timer.running ? "outline" : "default"}
                disabled={savingTimer || (missingProject && !timer.running)}
                onClick={handleStartPauseTimer}
              >
                {timer.running ? <PauseIcon /> : <PlayIcon />}
                {timer.running ? "Pause" : "Start"}
              </Button>

              {elapsedSeconds > 0 ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={savingTimer || missingProject}
                    onClick={handleStopAndSaveTimer}
                  >
                    {savingTimer ? <Loader2Icon className="animate-spin" /> : <SquareIcon />}
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={savingTimer}
                    onClick={handleResetTimer}
                    aria-label="Reset timer"
                  >
                    <RotateCcwIcon />
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* Summary KPIs */}
      <div className="meridian-metrics grid grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Logged hours</p>
          <p className="mt-1.5 text-2xl font-semibold tabular">
            {formatDuration(stats.totalMinutes)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">In current view (excl. rejected)</p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Billable ratio</p>
          <p className="mt-1.5 text-2xl font-semibold tabular">{stats.billablePct}%</p>
          <p className="mt-1 text-xs text-muted-foreground tabular">
            {formatDuration(stats.billableMinutes)} billable
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Pending approval</p>
          <p className="mt-1.5 text-2xl font-semibold tabular">{stats.pendingCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">Submitted entries awaiting review</p>
        </div>

        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Billable value</p>
          <p className="mt-1.5 text-2xl font-semibold tabular">
            {canViewAll ? formatMoney(stats.billableCents, workspaceCurrency) : "—"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {canViewAll ? "Snapshotted at project/member rate" : "Visible to Managers & Admins"}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "mine", label: "My entries", show: true },
              { key: "all", label: "All team", show: canViewAll },
              { key: "pending", label: "Pending approval", show: canApprove },
            ] as const
          )
            .filter((t) => t.show)
            .map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScope(tab.key)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  scope === tab.key
                    ? "border-brand/40 bg-brand/10 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
        </div>

        <Select value={projectFilter} onValueChange={setProjectFilter}>
          <SelectTrigger className="h-8 w-48 text-xs">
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

      {/* Timesheet table */}
      <div className="overflow-hidden rounded-xl border bg-card">
        {filteredEntries.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <ClockIcon className="size-5 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No time entries yet</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Start the live timer above or log time manually to track delivery effort and project
              burn.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Work &amp; Project</TableHead>
                {canViewAll ? <TableHead className="hidden md:table-cell">Member</TableHead> : null}
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
                {canViewAll ? (
                  <TableHead className="hidden text-right lg:table-cell">Value</TableHead>
                ) : null}
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEntries.map((entry) => {
                const statusMeta = TIME_STATUS_META[entry.status];
                const busy = busyEntryId === entry.id;
                const canDeleteRow =
                  canApprove ||
                  (entry.userId === currentUserId &&
                    entry.status !== "approved" &&
                    entry.status !== "invoiced");

                return (
                  <TableRow key={entry.id}>
                    <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular">
                      {formatIsoDate(entry.entryDate)}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium">{entry.description}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Link
                          href={routes.workspaceProject(workspaceSlug, entry.projectId)}
                          className="font-mono hover:text-foreground hover:underline"
                        >
                          {entry.projectKey}
                        </Link>
                        {entry.taskKey ? <span>· {entry.taskKey}</span> : null}
                        <span>· {entry.billable ? "Billable" : "Non-billable"}</span>
                      </div>
                    </TableCell>
                    {canViewAll ? (
                      <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                        {entry.userName}
                      </TableCell>
                    ) : null}
                    <TableCell className="font-mono text-xs font-medium whitespace-nowrap tabular">
                      {formatDuration(entry.durationMinutes)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="gap-1.5 font-normal">
                        <span
                          aria-hidden="true"
                          className={cn("size-1.5 rounded-full", statusMeta.dotClass)}
                        />
                        {statusMeta.label}
                      </Badge>
                    </TableCell>
                    {canViewAll ? (
                      <TableCell className="hidden text-right text-xs tabular lg:table-cell">
                        {entry.billable
                          ? formatMoney(entry.billableAmountCents, entry.currency)
                          : "—"}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canApprove && entry.status === "submitted" ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={busy}
                              onClick={() => handleReview(entry.id, "approved")}
                              title="Approve"
                            >
                              <CheckIcon className="text-success" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={busy}
                              onClick={() => handleReview(entry.id, "rejected")}
                              title="Reject"
                            >
                              <XIcon className="text-destructive" />
                            </Button>
                          </>
                        ) : null}
                        {canDeleteRow ? (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            disabled={busy}
                            onClick={() => handleDelete(entry.id)}
                            aria-label="Delete entry"
                          >
                            {busy ? (
                              <Loader2Icon className="animate-spin" />
                            ) : (
                              <Trash2Icon className="text-muted-foreground hover:text-destructive" />
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Manual Time Log Dialog */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Log time</DialogTitle>
            <DialogDescription>
              Record hours against a project and optional task. Billable rates apply automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleManualSubmit} className="space-y-4" noValidate>
            {mError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{mError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="m-project">Project</Label>
                <Select
                  value={mProjectId}
                  onValueChange={(v) => {
                    setMProjectId(v);
                    setMTaskId("__none__");
                  }}
                  disabled={mPending}
                >
                  <SelectTrigger id="m-project" className="w-full">
                    <SelectValue />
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

              <div className="space-y-1.5">
                <Label htmlFor="m-date">Date</Label>
                <Input
                  id="m-date"
                  type="date"
                  value={mDate}
                  onChange={(e) => setMDate(e.target.value)}
                  disabled={mPending}
                />
              </div>
            </div>

            {manualProjectTasks.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="m-task">Task (optional)</Label>
                <Select value={mTaskId} onValueChange={setMTaskId} disabled={mPending}>
                  <SelectTrigger id="m-task" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">General project work</SelectItem>
                    {manualProjectTasks.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.key} · {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-hrs">Hours</Label>
                <Input
                  id="m-hrs"
                  type="number"
                  min="0"
                  max="24"
                  value={mHours}
                  onChange={(e) => setMHours(e.target.value)}
                  disabled={mPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-mins">Minutes</Label>
                <Input
                  id="m-mins"
                  type="number"
                  min="0"
                  max="59"
                  value={mMinutes}
                  onChange={(e) => setMMinutes(e.target.value)}
                  disabled={mPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Billing</Label>
                <button
                  type="button"
                  onClick={() => setMBillable((b) => !b)}
                  disabled={mPending}
                  className={cn(
                    "flex h-9 w-full items-center justify-center rounded-md border text-xs font-medium transition-colors",
                    mBillable
                      ? "border-brand/40 bg-brand/10 text-foreground"
                      : "border-border bg-subtle text-muted-foreground",
                  )}
                >
                  {mBillable ? "Billable" : "Internal"}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="m-desc">Description</Label>
              <Input
                id="m-desc"
                placeholder="Architecture workshop and stakeholder review"
                value={mDescription}
                onChange={(e) => setMDescription(e.target.value)}
                disabled={mPending}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setManualOpen(false)}
                disabled={mPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={mPending}>
                {mPending ? <Loader2Icon className="animate-spin" /> : <ClockIcon />}
                Save time entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
