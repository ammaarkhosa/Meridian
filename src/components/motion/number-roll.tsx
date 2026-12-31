"use client";

import NumberFlow, { type Format } from "@number-flow/react";

import { cn } from "@/lib/utils";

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
      transformTiming={{ duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      spinTiming={{ duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      opacityTiming={{ duration: 180, easing: "ease-out" }}
    />
  );
}
