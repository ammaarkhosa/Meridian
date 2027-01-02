"use client";

import { CheckIcon, CopyIcon, SearchIcon, StarIcon, XIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { IconSwap } from "@/components/motion/micro-interactions";
import { transitions } from "@/components/motion/tokens";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Effect #10 (Spotlight Cards): Ultra-quiet 4-6% hue-matched radial light tracking
 * pointer coordinates via CSS custom properties (--mx, --my) — zero React re-renders.
 * Automatically disabled on touch devices and prefers-reduced-motion.
 */
export function SpotlightSurface({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  return (
    <div
      ref={ref}
      onPointerMove={reduced ? undefined : handlePointerMove}
      className={cn("meridian-spotlight meridian-cockpit-card relative overflow-hidden", className)}
    >
      {children}
    </div>
  );
}

/** Draw the trend and reveal its most recent point within the same 240ms. */
export function SparklineDraw({
  values,
  tone = "brand",
  height = 32,
  width = 96,
  ariaLabel,
  className,
}: {
  values: number[];
  tone?: "brand" | "success" | "warning" | "destructive";
  height?: number;
  width?: number;
  ariaLabel: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const samples = values.filter(Number.isFinite);
  const safeValues = samples.length >= 2 ? samples : [samples[0] ?? 0, samples[0] ?? 0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = Math.max(1, max - min);
  const padY = 4;
  const innerH = height - padY * 2;
  const stepX = width / Math.max(1, safeValues.length - 1);

  const coords = safeValues.map((v, idx) => ({
    x: Number((idx * stepX).toFixed(1)),
    y: Number((height - padY - ((v - min) / range) * innerH).toFixed(1)),
  }));

  const linePath = coords.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x} ${pt.y}`).join(" ");
  const areaPath = `${linePath} L${width} ${height} L0 ${height} Z`;

  const strokeClass =
    tone === "success"
      ? "text-success"
      : tone === "warning"
        ? "text-warning"
        : tone === "destructive"
          ? "text-destructive"
          : "text-brand";

  const last = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className={cn("shrink-0 overflow-visible", strokeClass, className)}
    >
      <path d={areaPath} fill="currentColor" fillOpacity={0.08} />
      <m.path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduced ? transitions.instant : transitions.slow}
      />
      {last ? (
        <m.circle
          cx={last.x}
          cy={last.y}
          r={2.5}
          fill="currentColor"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? transitions.instant : { ...transitions.fast, delay: 0.12 }}
        />
      ) : null}
    </svg>
  );
}

/** Clear the filter synchronously and keep typing available during its short fade. */
export function DissolveSearchInput({
  value,
  onChange,
  placeholder = "Filter...",
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = useReducedMotion();
  const [ghost, setGhost] = useState<string | null>(null);

  function handleClear() {
    if (!reduced) setGhost(value);
    onChange("");
    inputRef.current?.focus();
  }

  return (
    <div className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => {
          if (ghost) setGhost(null);
          onChange(e.target.value);
        }}
        placeholder={ghost ? "" : placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-8 pr-8 pl-8 text-xs max-sm:pr-11 pointer-coarse:pr-11"
      />
      {ghost ? (
        <m.span
          key={ghost}
          initial={{ opacity: 0.7, y: 0 }}
          animate={{ opacity: 0, y: -2 }}
          transition={transitions.fast}
          onAnimationComplete={() => setGhost(null)}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-8 left-8 -translate-y-1/2 truncate text-xs text-muted-foreground max-sm:text-base pointer-coarse:text-base"
        >
          {ghost}
        </m.span>
      ) : null}
      {value ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear filter"
          className="absolute top-1/2 right-0 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:size-11 pointer-coarse:size-11"
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

/** Confirm a copy only when the browser has written the record identifier. */
export function CopyKeyBadge({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`Copied ${value}`);
    } catch {
      setCopied(false);
      toast.error("Could not copy. Check clipboard permissions and try again.");
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${value}`}
      aria-label={`Copy ${value}`}
      className={cn(
        "group/copy relative inline-flex cursor-pointer items-center gap-1 rounded-xs border bg-surface-1 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-brand/50 hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:top-1/2 pointer-coarse:after:h-11 pointer-coarse:after:-translate-y-1/2",
        className,
      )}
    >
      <span>{value}</span>
      <IconSwap iconKey={copied ? "check" : "copy"} className="size-3">
        {copied ? (
          <CheckIcon className="size-2.5 text-success" />
        ) : (
          <CopyIcon className="size-2.5 text-muted-foreground opacity-60 transition-opacity group-hover/copy:opacity-100" />
        )}
      </IconSwap>
    </button>
  );
}

/** A short press acknowledges the action while the fill conveys pin state. */
export function PinStarButton({
  pinned,
  onToggle,
  label,
  className,
}: {
  pinned: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <m.button
      type="button"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      whileTap={reduced ? undefined : { scale: 0.97 }}
      transition={transitions.spring}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        "relative inline-flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:after:absolute pointer-coarse:after:-inset-2",
        pinned ? "text-warning" : "text-muted-foreground/55 hover:text-foreground",
        className,
      )}
    >
      <StarIcon className={cn("size-3.5", pinned && "fill-current")} />
    </m.button>
  );
}

/**
 * Odoo-inspired Stage Progression Chevron Bar: displays lifecycle stages with
 * completed / active / upcoming visual semantics and optional click-to-advance.
 */
export function StageChevronBar<T extends string>({
  stages,
  currentStage,
  disabled,
  onSelect,
  className,
}: {
  stages: Array<{ value: T; label: string }>;
  currentStage: T;
  disabled?: boolean;
  onSelect?: (stage: T) => void;
  className?: string;
}) {
  const currentIndex = stages.findIndex((s) => s.value === currentStage);

  return (
    <ol
      aria-label="Stage progression"
      className={cn(
        "flex w-full items-stretch overflow-x-auto rounded-lg border bg-surface-1 p-0.5 text-[11px]",
        className,
      )}
    >
      {stages.map((stage, idx) => {
        const isCurrent = stage.value === currentStage;
        const isPast = currentIndex > idx;
        const clickable = Boolean(onSelect) && !disabled && !isCurrent;

        return (
          <li key={stage.value} className="flex flex-auto shrink-0 items-center">
            <button
              type="button"
              disabled={!clickable}
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => clickable && onSelect?.(stage.value)}
              className={cn(
                "relative flex min-h-7 w-full items-center justify-center gap-1 rounded-md px-1.5 font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:px-2.5",
                onSelect && "max-md:min-h-11 pointer-coarse:min-h-11",
                isCurrent
                  ? "bg-brand text-brand-foreground shadow-2xs"
                  : isPast
                    ? "text-foreground hover:bg-muted/80"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                clickable ? "cursor-pointer" : "cursor-default",
                onSelect && "max-sm:min-h-11 pointer-coarse:min-h-11",
                disabled && "opacity-60",
              )}
            >
              {isPast ? (
                <CheckIcon className="size-3 shrink-0 text-success" aria-hidden="true" />
              ) : null}
              <span className="truncate">{stage.label}</span>
            </button>
            {idx < stages.length - 1 ? (
              <span aria-hidden="true" className="mx-0.5 text-[10px] text-border select-none">
                ›
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
