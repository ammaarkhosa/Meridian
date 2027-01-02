"use client";

import { type HTMLMotionProps, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";

import { cn } from "@/lib/utils";

import { transitions } from "./tokens";

type FadeInProps = HTMLMotionProps<"div"> & {
  /** Delay in seconds. Use steps of 0.025–0.04 for staggered groups. */
  delay?: number;
  /** Vertical offset in px the element travels while fading in. */
  y?: number;
};

/** Keep server-rendered content readable even while hydration is pending. */
export function FadeIn({ delay = 0, y = 4, transition, className, ...props }: FadeInProps) {
  const reduced = useReducedMotion();
  return (
    <m.div
      className={cn("motion-reduce:transform-none! motion-reduce:opacity-100!", className)}
      initial={{ opacity: 0.86, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduced
          ? transitions.instant
          : { ...transitions.base, delay: Math.min(0.2, Math.max(0, delay)), ...transition }
      }
      {...props}
    />
  );
}
