"use client";

import { CalendarRangeIcon, FlagIcon, LockIcon } from "lucide-react";
import { useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import { TASK_STATUS_META } from "@/lib/validations/task";
import { type ProjectMilestoneItem } from "@/server/services/milestone.service";
import { type ProjectTaskItem } from "@/server/services/task.service";

type ProjectGanttTimelineProps = {
  projectStartDate: string | null;
  projectTargetDate: string | null;
  milestones: ProjectMilestoneItem[];
  tasks: ProjectTaskItem[];
  onSelectTask: (taskId: string) => void;
};

type ZoomWindow = 30 | 60 | 90;

const DAY_MS = 24 * 60 * 60 * 1000;
const ROW_HEIGHT = 36;

function parseIsoUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatShortUtc(ts: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(ts));
}

export function ProjectGanttTimeline({
  projectStartDate,
  projectTargetDate,
  milestones,
  tasks,
  onSelectTask,
}: ProjectGanttTimelineProps) {
  const [zoomDays, setZoomDays] = useState<ZoomWindow>(60);

  const datedTasks = useMemo(() => tasks.filter((t) => Boolean(t.startDate || t.dueDate)), [tasks]);
  const datedMilestones = useMemo(
    () => milestones.filter((m) => Boolean(m.startDate || m.dueDate)),
    [milestones],
  );

  const windowRange = useMemo(() => {
    const timestamps: number[] = [];
    if (projectStartDate) timestamps.push(parseIsoUtc(projectStartDate));
    if (projectTargetDate) timestamps.push(parseIsoUtc(projectTargetDate));
    for (const m of datedMilestones) {
      if (m.startDate) timestamps.push(parseIsoUtc(m.startDate));
      if (m.dueDate) timestamps.push(parseIsoUtc(m.dueDate));
    }
    for (const t of datedTasks) {
      if (t.startDate) timestamps.push(parseIsoUtc(t.startDate));
      if (t.dueDate) timestamps.push(parseIsoUtc(t.dueDate));
    }

    if (timestamps.length === 0) return null;

    const minRaw = Math.min(...timestamps);
    const maxRaw = Math.max(...timestamps);
    const start = minRaw - 2 * DAY_MS;
    const minEnd = start + zoomDays * DAY_MS;
    const end = Math.max(minEnd, maxRaw + 3 * DAY_MS);
    const span = Math.max(DAY_MS, end - start);

    const tickCount = 6;
    const ticks = Array.from({ length: tickCount }, (_, i) => {
      const ratio = i / (tickCount - 1);
      const ts = start + ratio * span;
      return { ratio: ratio * 100, label: formatShortUtc(ts) };
    });

    return { start, end, span, ticks };
  }, [datedMilestones, datedTasks, projectStartDate, projectTargetDate, zoomDays]);

  const rows = useMemo(() => {
    type RowItem =
      | {
          kind: "milestone";
          id: string;
          label: string;
          sublabel: string;
          startTs: number;
          endTs: number;
          status: ProjectMilestoneItem["status"];
          progressPercent: number;
        }
      | {
          kind: "task";
          id: string;
          task: ProjectTaskItem;
          label: string;
          sublabel: string;
          startTs: number;
          endTs: number;
        };

    const result: RowItem[] = [];
    for (const m of datedMilestones) {
      const s = m.startDate ? parseIsoUtc(m.startDate) : parseIsoUtc(m.dueDate!);
      const e = m.dueDate ? parseIsoUtc(m.dueDate) : s;
      result.push({
        kind: "milestone",
        id: m.id,
        label: m.name,
        sublabel: `${m.progressPercent}%`,
        startTs: Math.min(s, e),
        endTs: Math.max(s, e),
        status: m.status,
        progressPercent: m.progressPercent,
      });
    }
    for (const t of datedTasks) {
      const s = t.startDate ? parseIsoUtc(t.startDate) : parseIsoUtc(t.dueDate!) - 2 * DAY_MS;
      const e = t.dueDate ? parseIsoUtc(t.dueDate) : s + 2 * DAY_MS;
      result.push({
        kind: "task",
        id: t.id,
        task: t,
        label: `${t.key} ${t.title}`,
        sublabel: TASK_STATUS_META[t.status].label,
        startTs: Math.min(s, e),
        endTs: Math.max(s, e),
      });
    }
    return result;
  }, [datedMilestones, datedTasks]);

  if (!windowRange || rows.length === 0) {
    return null;
  }

  const todayUtc = parseIsoUtc(new Date().toISOString().slice(0, 10));
  const todayPct = ((todayUtc - windowRange.start) / windowRange.span) * 100;
  const showToday = todayPct >= 0 && todayPct <= 100;

  // Compute task bar coordinates for SVG dependency connectors
  const taskCoords = new Map<string, { rowIdx: number; leftPct: number; rightPct: number }>();
  rows.forEach((row, idx) => {
    if (row.kind !== "task") return;
    const leftPct = Math.max(
      0,
      Math.min(97, ((row.startTs - windowRange.start) / windowRange.span) * 100),
    );
    const widthPct = Math.max(
      2.5,
      Math.min(100 - leftPct, ((row.endTs - row.startTs) / windowRange.span) * 100),
    );
    taskCoords.set(row.id, { rowIdx: idx, leftPct, rightPct: leftPct + widthPct });
  });

  const dependencyPaths: Array<{ id: string; x1: number; y1: number; x2: number; y2: number }> = [];
  rows.forEach((row) => {
    if (row.kind !== "task") return;
    const to = taskCoords.get(row.id);
    if (!to) return;
    for (const blocker of row.task.blockedBy) {
      const from = taskCoords.get(blocker.taskId);
      if (!from) continue;
      dependencyPaths.push({
        id: `${blocker.taskId}->${row.id}`,
        x1: from.rightPct,
        y1: from.rowIdx * ROW_HEIGHT + ROW_HEIGHT / 2,
        x2: to.leftPct,
        y2: to.rowIdx * ROW_HEIGHT + ROW_HEIGHT / 2,
      });
    }
  });

  const chartHeight = rows.length * ROW_HEIGHT;

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5">
        <div className="flex items-center gap-2">
          <CalendarRangeIcon className="size-4 text-muted-foreground" />
          <h3 className="text-sm font-semibold">Interactive Gantt Schedule</h3>
          <span className="text-xs text-muted-foreground tabular">
            ({datedMilestones.length} milestones · {datedTasks.length} dated tasks)
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-lg border bg-muted/40 p-0.5">
          {([30, 60, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setZoomDays(days)}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                zoomDays === days
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {days}d
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Time axis header */}
          <div className="grid grid-cols-12 border-b bg-muted/25 px-4 py-2 text-[11px] text-muted-foreground">
            <div className="col-span-4 font-medium">Deliverable</div>
            <div className="relative col-span-8 h-4">
              {windowRange.ticks.map((tick, idx) => (
                <span
                  key={idx}
                  style={{
                    left: `${tick.ratio}%`,
                    transform:
                      idx === 0
                        ? "translateX(0%)"
                        : idx === windowRange.ticks.length - 1
                          ? "translateX(-100%)"
                          : "translateX(-50%)",
                  }}
                  className="absolute top-0 whitespace-nowrap tabular"
                >
                  {tick.label}
                </span>
              ))}
            </div>
          </div>

          {/* Gantt rows + dependency SVG overlay */}
          <div className="grid grid-cols-12 px-4">
            {/* Left label column */}
            <div className="col-span-4 divide-y border-r pr-3">
              {rows.map((row) => (
                <div
                  key={row.id}
                  style={{ height: ROW_HEIGHT }}
                  className="flex items-center justify-between gap-2"
                >
                  {row.kind === "milestone" ? (
                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                      <FlagIcon className="size-3 shrink-0 text-brand" />
                      <span className="truncate">{row.label}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectTask(row.id)}
                      className="flex min-w-0 items-center gap-1.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {row.task.isBlocked ? (
                        <LockIcon className="size-3 shrink-0 text-warning" />
                      ) : null}
                      <span className="truncate">{row.label}</span>
                    </button>
                  )}
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular">
                    {row.sublabel}
                  </span>
                </div>
              ))}
            </div>

            {/* Right bars + SVG grid/dependency overlay */}
            <div className="relative col-span-8" style={{ height: chartHeight }}>
              {/* Vertical grid ticks */}
              {windowRange.ticks.map((tick, idx) => (
                <div
                  key={idx}
                  style={{ left: `${tick.ratio}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-border/50"
                />
              ))}

              {/* Today vertical indicator */}
              {showToday ? (
                <div
                  style={{ left: `${todayPct}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-destructive/75"
                  title="Today"
                />
              ) : null}

              {/* SVG Dependency Arrows (percentage viewBox X 0..100, pixel Y) */}
              {dependencyPaths.length > 0 ? (
                <svg
                  viewBox={`0 0 100 ${chartHeight}`}
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 size-full"
                  aria-hidden="true"
                >
                  {dependencyPaths.map((dep) => {
                    const midX = dep.x1 + (dep.x2 - dep.x1) * 0.5;
                    return (
                      <path
                        key={dep.id}
                        d={`M ${dep.x1} ${dep.y1} C ${midX} ${dep.y1}, ${midX} ${dep.y2}, ${dep.x2} ${dep.y2}`}
                        fill="none"
                        stroke="var(--warning)"
                        strokeOpacity="0.65"
                        strokeWidth="1.25"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </svg>
              ) : null}

              {/* Horizontal rows */}
              {rows.map((row, idx) => {
                const leftPct = Math.max(
                  0,
                  Math.min(97, ((row.startTs - windowRange.start) / windowRange.span) * 100),
                );
                const widthPct = Math.max(
                  2.5,
                  Math.min(100 - leftPct, ((row.endTs - row.startTs) / windowRange.span) * 100),
                );

                return (
                  <div
                    key={row.id}
                    style={{ top: idx * ROW_HEIGHT, height: ROW_HEIGHT }}
                    className="absolute inset-x-0 border-b border-border/40"
                  >
                    {row.kind === "milestone" ? (
                      <div
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={cn(
                          "absolute top-2 bottom-2 rounded-xs border",
                          row.status === "completed"
                            ? "border-success/50 bg-success/25"
                            : row.status === "missed"
                              ? "border-destructive/50 bg-destructive/25"
                              : "border-brand/50 bg-brand/20",
                        )}
                        title={`${row.label} (${row.progressPercent}%)`}
                      >
                        <div
                          className={cn(
                            "h-full rounded-xs",
                            row.status === "completed" ? "bg-success/80" : "bg-brand/75",
                          )}
                          style={{ width: `${row.progressPercent}%` }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectTask(row.id)}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={cn(
                          "absolute top-2 bottom-2 rounded-xs transition-opacity hover:opacity-100",
                          row.task.status === "done"
                            ? "bg-success/80"
                            : row.task.status === "in_review"
                              ? "bg-warning/85"
                              : row.task.status === "in_progress"
                                ? "bg-info/85"
                                : "bg-foreground/35",
                        )}
                        title={`${row.task.key}: ${row.task.title} (${TASK_STATUS_META[row.task.status].label})`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
