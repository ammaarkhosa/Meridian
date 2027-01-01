"use client";

import { CheckIcon, CopyIcon, SearchIcon, StarIcon, XIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { IconSwap } from "@/components/motion/micro-interactions";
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

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={cn("meridian-spotlight meridian-cockpit-card relative overflow-hidden", className)}
    >
      {children}
    </div>
  );
}

/**
 * Effect #05 (Line -> Draw): Crisp inline SVG sparkline drawing once via pathLength
 * over 350ms ease-out. Zero chart library overhead, tabular precision.
 */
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
  const safeValues = values.length >= 2 ? values : [0, 0];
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
      <motion.path
        d={linePath}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      />
      {last ? (
        <motion.circle
          cx={last.x}
          cy={last.y}
          r={2.5}
          fill="currentColor"
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2, delay: 0.28, ease: [0.22, 1, 0.36, 1] }}
        />
      ) : null}
    </svg>
  );
}

/**
 * Effect #11 (Input Clear with Dissolve): Reusable filter bar search input.
 * Clicking clear immediately resets the value, preserves keyboard focus, and
 * dissolves the previous query ghost (blur 3px + scale 0.98 over 150ms).
 */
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
  const timerRef = useRef<number | null>(null);
  const [ghost, setGhost] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClear = useCallback(() => {
    if (!value) {
      inputRef.current?.focus();
      return;
    }
    setGhost(value);
    onChange("");
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setGhost(null), 160);
    inputRef.current?.focus();
  }, [onChange, value]);

  return (
    <div className={cn("relative", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className="h-8 pr-7 pl-8 text-xs"
      />
      <AnimatePresence>
        {ghost ? (
          <motion.span
            key="filter-dissolve-ghost"
            initial={{ opacity: 0.7, filter: "blur(0px)", scale: 1 }}
            animate={{ opacity: 0, filter: "blur(3px)", scale: 0.98 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-8 flex items-center text-xs text-muted-foreground"
          >
            {ghost}
          </motion.span>
        ) : null}
      </AnimatePresence>
      {value ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear filter"
          className="absolute top-1/2 right-1 inline-flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Effect #6 (Icon Swap): Clickable monospace identifier badge (e.g. MRD-41, VTX)
 * that copies to clipboard with a 160ms Copy -> Check spring cross-fade.
 */
export function CopyKeyBadge({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard
      .writeText(value)
      .then(() => {
        setCopied(true);
        toast.success(`Copied ${value}`);
        window.setTimeout(() => setCopied(false), 1400);
      })
      .catch(() => {
        // Ignore clipboard denial.
      });
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={`Copy ${value}`}
      aria-label={`Copy ${value}`}
      className={cn(
        "group/copy inline-flex cursor-pointer items-center gap-1 rounded-xs border bg-surface-1 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-brand/50 hover:text-brand focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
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

/**
 * Effect #18 (Adapted Like -> Pin/Favorite Spring): Tactile spring pop
 * (scale 0.85 -> 1.18 -> 1.0) with subtle micro-ring pulse for pinning records.
 */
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
  return (
    <motion.button
      type="button"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.85 }}
      animate={pinned ? { scale: [0.88, 1.18, 1] } : { scale: 1 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        "relative inline-flex size-7 cursor-pointer items-center justify-center rounded-md transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        pinned ? "text-warning" : "text-muted-foreground/55 hover:text-foreground",
        className,
      )}
    >
      <StarIcon className={cn("size-3.5", pinned && "fill-current")} />
    </motion.button>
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
          <li key={stage.value} className="flex min-w-0 flex-1 items-center">
            <button
              type="button"
              disabled={!clickable}
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => clickable && onSelect?.(stage.value)}
              className={cn(
                "relative flex h-7 w-full items-center justify-center gap-1.5 rounded-md px-2.5 font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                isCurrent
                  ? "bg-brand text-brand-foreground shadow-2xs"
                  : isPast
                    ? "text-foreground hover:bg-muted/80"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                clickable ? "cursor-pointer" : "cursor-default",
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

/**
 * Effect #4 (Confetti Burst — Peak-End Only): Lightweight 22-particle hue-matched
 * canvas burst with gravity and air drag, auto-disposing in <1.1s.
 * Reserved strictly for workspace first-setup seeding & major approval sign-offs.
 */
export function triggerPeakEndConfetti(origin?: { x?: number; y?: number }) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9998";

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  document.body.appendChild(canvas);

  const cx = origin?.x ?? w * 0.5;
  const cy = origin?.y ?? h * 0.36;
  const rootStyles = window.getComputedStyle(document.documentElement);
  const palette = ["--brand", "--chart-2", "--success", "--warning", "--info"]
    .map((token) => rootStyles.getPropertyValue(token).trim())
    .filter(Boolean);
  const colors = palette.length > 0 ? palette : ["oklch(0.445 0.089 176)"];

  const particles = Array.from({ length: 22 }, (_, i) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 4.2 + Math.random() * 5.6;
    return {
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      size: 4 + Math.random() * 3.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colors[i % colors.length],
    };
  });

  const start = performance.now();
  const duration = 1050;

  function frame(now: number) {
    if (!ctx) return;
    const elapsed = now - start;
    const progress = Math.min(1, elapsed / duration);
    ctx.clearRect(0, 0, w, h);

    for (const p of particles) {
      p.vx *= 0.975;
      p.vy = p.vy * 0.98 + 0.22;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;

      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress * progress);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
      ctx.restore();
    }

    if (elapsed < duration) {
      window.requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  }

  window.requestAnimationFrame(frame);
}
