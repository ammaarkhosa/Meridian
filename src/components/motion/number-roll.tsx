"use client";

import NumberFlow, { type Format } from "@number-flow/react";

import { cn } from "@/lib/utils";

import { durations, easings } from "./tokens";

const rollTiming = {
  duration: durations.slow * 1000,
  easing: `cubic-bezier(${easings.out.join(", ")})`,
};

type NumberRollProps = {
  value: number;
  format?: Format;
  prefix?: string;
  suffix?: string;
  className?: string;
};

/**
 * Per-digit spring-rolling KPI counter powered by @number-flow/react.
 * Uses slashed-zero tabular numerals and automatically honors prefers-reduced-motion.
 */
export function NumberRoll({ value, format, prefix, suffix, className }: NumberRollProps) {
  const safeValue = Number.isFinite(value) ? value : 0;

  return (
    <NumberFlow
      value={safeValue}
      format={format}
      prefix={prefix}
      suffix={suffix}
      className={cn("tabular", className)}
      respectMotionPreference
      transformTiming={rollTiming}
      spinTiming={rollTiming}
      opacityTiming={{ duration: durations.base * 1000, easing: rollTiming.easing }}
    />
  );
}
