"use client";

import { CheckCircle2Icon, MinusCircleIcon, XCircleIcon } from "lucide-react";
import { type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * AffectUI-inspired Filter Menu rail: single-line, accessible toggle chips
 * with optional tabular counts and zero layout shift on state transitions.
 */
export type FilterChipOption<T extends string> = {
  value: T;
  label: string;
  count?: number;
};

export function FilterChipBar<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = "Filter records",
  className,
}: {
  options: ReadonlyArray<FilterChipOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              active
                ? "border-brand/40 bg-brand/10 text-foreground"
                : "border-border bg-card text-muted-foreground hover:bg-surface-3/60 hover:text-foreground",
            )}
          >
            <span>{opt.label}</span>
            {typeof opt.count === "number" ? (
              <span
                className={cn(
                  "rounded-sm px-1 py-0.25 font-mono text-[10px] leading-none tabular",
                  active ? "bg-brand/15 text-foreground" : "bg-muted text-muted-foreground",
                )}
              >
                {opt.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * AffectUI-inspired Change Summary strip: renders an audited decision or
 * revision summary with actor attribution, tabular timestamp, and hanging quote.
 */
export function ChangeSummaryStrip({
  actor,
  timestamp,
  label,
  quote,
  tone = "neutral",
  className,
}: {
  actor: string;
  timestamp: string;
  label?: string;
  quote?: string | null;
  tone?: "neutral" | "success" | "warning" | "destructive";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-2.5 text-xs",
        tone === "success"
          ? "border-success/25 bg-success/5"
          : tone === "warning"
            ? "border-warning/30 bg-warning/5"
            : tone === "destructive"
              ? "border-destructive/25 bg-destructive/5"
              : "bg-surface-1",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <span className="font-medium text-foreground">{actor}</span>
        {label ? <span className="text-muted-foreground">{label}</span> : null}
        <span className="font-mono text-[11px] text-muted-foreground tabular">{timestamp}</span>
      </div>
      {quote ? (
        <blockquote className="mt-1.5 pl-1.5 hanging-quote text-muted-foreground">
          &ldquo;{quote}&rdquo;
        </blockquote>
      ) : null}
    </div>
  );
}

/**
 * AffectUI-inspired Trace Waterfall: visualizes chronological automation/event
 * executions with explicit icon + word status (WCAG 1.4.1) and trigger span.
 */
export type TraceWaterfallItem = {
  id: string;
  title: string;
  triggerLabel: string;
  summary: string;
  errorMessage?: string | null;
  status: "succeeded" | "failed" | "skipped";
  timestamp: string;
  meta?: ReactNode;
};

export function TraceWaterfall({
  items,
  emptyMessage = "No trace executions recorded yet.",
  className,
}: {
  items: ReadonlyArray<TraceWaterfallItem>;
  emptyMessage?: string;
  className?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-xs text-muted-foreground">{emptyMessage}</div>
    );
  }

  return (
    <ol aria-label="Execution trace waterfall" className={cn("divide-y", className)}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <li
            key={item.id}
            className="flex flex-col gap-2 px-5 py-3.5 transition-colors hover:bg-surface-1/60 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              {/* Vertical trace rail */}
              <div className="flex flex-col items-center pt-1" aria-hidden="true">
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-sm border",
                    item.status === "succeeded"
                      ? "border-success/35 bg-success/10 text-success"
                      : item.status === "failed"
                        ? "border-destructive/35 bg-destructive/10 text-destructive"
                        : "border-border bg-surface-1 text-muted-foreground",
                  )}
                >
                  {item.status === "succeeded" ? (
                    <CheckCircle2Icon className="size-3" />
                  ) : item.status === "failed" ? (
                    <XCircleIcon className="size-3" />
                  ) : (
                    <MinusCircleIcon className="size-3" />
                  )}
                </span>
                {!isLast ? <span className="mt-1 h-4 w-px bg-border" /> : null}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{item.title}</span>
                  <Badge variant="outline" className="font-mono text-[10px] font-normal">
                    {item.triggerLabel}
                  </Badge>
                  {item.status === "succeeded" ? (
                    <Badge variant="secondary" className="gap-1 text-[11px] text-success">
                      <CheckCircle2Icon className="size-3" />
                      Succeeded
                    </Badge>
                  ) : item.status === "failed" ? (
                    <Badge variant="destructive" className="gap-1 text-[11px]">
                      <XCircleIcon className="size-3" />
                      Failed
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-[11px] text-muted-foreground">
                      <MinusCircleIcon className="size-3" />
                      Skipped
                    </Badge>
                  )}
                </div>

                <p className="mt-1 text-xs text-muted-foreground">{item.summary}</p>
                {item.errorMessage ? (
                  <p className="mt-1 text-xs font-medium text-destructive">{item.errorMessage}</p>
                ) : null}
                {item.meta ? <div className="mt-1.5">{item.meta}</div> : null}
              </div>
            </div>

            <time className="shrink-0 pl-8 font-mono text-[11px] text-muted-foreground tabular sm:pl-0">
              {item.timestamp}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
