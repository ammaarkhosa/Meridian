"use client";

import { motion, type HTMLMotionProps } from "motion/react";

import { transitions } from "./tokens";

type FadeInProps = HTMLMotionProps<"div"> & {
  /** Delay in seconds; use small steps (0.04–0.08) for staggered groups. */
  delay?: number;
  /** Vertical offset in px the element travels while fading in. */
  y?: number;
};

/** Subtle enter animation for page sections. Honours reduced-motion via MotionConfig. */
export function FadeIn({ delay = 0, y = 6, transition, ...props }: FadeInProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...transitions.slow, delay, ...transition }}
      {...props}
    />
  );
}
