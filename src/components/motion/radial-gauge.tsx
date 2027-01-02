"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";

import { transitions } from "@/components/motion/tokens";
import { cn } from "@/lib/utils";

type RadialGaugeProps = {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: "brand" | "success" | "warning" | "destructive";
  label?: string;
  className?: string;
};

const TONE_STROKE: Record<NonNullable<RadialGaugeProps["tone"]>, string> = {
  brand: "stroke-brand",
  success: "stroke-success",
  warning: "stroke-warning",
  destructive: "stroke-destructive",
};

/** Crisp animated SVG radial ring gauge with tabular percentage readout. */
export function RadialGauge({
  value,
  size = 56,
  strokeWidth = 5,
  tone = "brand",
  label,
  className,
}: RadialGaugeProps) {
  const reduced = useReducedMotion();
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className={cn("relative inline-flex shrink-0 items-center justify-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ? `${label}: ${clamped}%` : `${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-muted"
        />
        <m.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={false}
          animate={{ strokeDashoffset: circumference * (1 - clamped / 100) }}
          transition={reduced ? transitions.instant : transitions.slow}
          className={TONE_STROKE[tone]}
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold tracking-tight text-foreground tabular">
        {clamped}%
      </span>
    </div>
  );
}
