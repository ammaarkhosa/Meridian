import { type Transition } from "motion/react";

/**
 * Motion tokens (locked in DESIGN.md).
 * Standard UI transitions stay within 120–250ms using exponential ease-out.
 * high-frequency keyboard actions (Cmd+K, J/K, rapid filters) run at 0ms.
 */
export const durations = {
  instant: 0,
  fast: 0.12,
  base: 0.18,
  slow: 0.24,
} as const;

export const easings = {
  /** Exponential ease-out for enter / state transitions (never linear). */
  out: [0.22, 1, 0.36, 1],
  /** Crisp exit curve for departing overlays. */
  in: [0.4, 0, 1, 1],
} as const;

export const transitions = {
  instant: { duration: durations.instant },
  fast: { duration: durations.fast, ease: easings.out },
  base: { duration: durations.base, ease: easings.out },
  slow: { duration: durations.slow, ease: easings.out },
  /** Non-overshooting transitions for layout / tab indicators / Kanban cards. */
  spring: { type: "spring", duration: 0.24, bounce: 0 },
} satisfies Record<string, Transition>;
