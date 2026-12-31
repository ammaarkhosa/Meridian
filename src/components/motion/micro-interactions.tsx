"use client";

import { AnimatePresence, motion } from "motion/react";
import { type ComponentProps, type ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

import { transitions } from "./tokens";

/**
 * Effect #14: Inline translucent highlight sweeping across muted status text
 * (replaces generic spinners for "Searching Neon...", "Generating brief...", etc.).
 */
export function ShimmerText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("meridian-shimmer-text inline-block font-medium", className)}>
      {children}
    </span>
  );
}

/**
 * Effect #6: Simultaneous cross-fade + scale (0.6 -> 1) + rotation (-20deg -> 0)
 * inside a fixed box over 160ms. Ideal for theme toggles, copy buttons, and sort controls.
 */
export function IconSwap({
  iconKey,
  children,
  className,
}: {
  iconKey: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex size-4 items-center justify-center", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={iconKey}
          initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.6, rotate: 20 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Effect #3 + Anticipation: Fixed-height CTA button that slides labels vertically
 * across idle -> pending -> success without layout width jitter.
 */
export function TextStateButton({
  state,
  idleLabel,
  pendingLabel,
  successLabel = "Saved",
  idleIcon,
  successIcon,
  className,
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & {
  state: "idle" | "pending" | "success";
  idleLabel: string;
  pendingLabel: string;
  successLabel?: string;
  idleIcon?: ReactNode;
  successIcon?: ReactNode;
}) {
  const activeLabel =
    state === "pending" ? pendingLabel : state === "success" ? successLabel : idleLabel;

  return (
    <Button
      disabled={disabled || state === "pending"}
      className={cn("relative overflow-hidden whitespace-nowrap active:scale-[0.97]", className)}
      {...props}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={state}
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={transitions.base}
          className="inline-flex items-center justify-center gap-1.5"
        >
          {state === "idle" && idleIcon ? idleIcon : null}
          {state === "success" && successIcon ? successIcon : null}
          {state === "pending" ? (
            <ShimmerText className="text-current">{activeLabel}</ShimmerText>
          ) : (
            <span>{activeLabel}</span>
          )}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}

/**
 * Effect #20: Self-drawing tactile checkbox using pathLength="1" and
 * stroke-dasharray="1 2" (prevents Chromium's stray round-cap dot at offset 1).
 */
export function AnimatedCheckbox({
  checked,
  disabled,
  onToggle,
  ariaLabel,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      animate={{ scale: checked ? [0.94, 1] : 1 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      onClick={onToggle}
      className={cn(
        "inline-flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
        checked
          ? "border-success bg-success text-white"
          : "border-muted-foreground/45 bg-background hover:border-foreground/70",
        className,
      )}
    >
      <svg viewBox="0 0 12 12" fill="none" className="size-3" aria-hidden="true">
        <motion.path
          d="M2.5 6.2L5 8.7L9.6 3.5"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray="1 2"
          initial={false}
          animate={{
            strokeDashoffset: checked ? 0 : 1,
            opacity: checked ? 1 : 0,
          }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </motion.button>
  );
}

/**
 * Effect #7: Sequential SVG ring + tick draw paired with immediate aria-live status.
 */
export function SuccessCheck({ label, className }: { label?: string; className?: string }) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-1.5", className)}
    >
      <svg viewBox="0 0 20 20" fill="none" className="size-4.5 text-success" aria-hidden="true">
        <motion.circle
          cx="10"
          cy="10"
          r="8"
          stroke="currentColor"
          strokeWidth={1.75}
          pathLength={1}
          strokeDasharray="1 2"
          initial={{ strokeDashoffset: 1 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        />
        <motion.path
          d="M6.5 10.2L8.9 12.6L13.7 7.6"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray="1 2"
          initial={{ strokeDashoffset: 1 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ duration: 0.18, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      {label ? <span className="text-xs font-medium text-foreground">{label}</span> : null}
    </span>
  );
}

/**
 * Effect #8 + Polish Tip #8: Overlapping -space-x-2 avatar stack fanning apart cleanly
 * on hover with isolation: isolate so group dimming never creates dark overlap seams.
 */
export function AvatarStack({
  people,
  maxVisible = 4,
  className,
}: {
  people: Array<{ id: string; name: string; role?: string }>;
  maxVisible?: number;
  className?: string;
}) {
  if (people.length === 0) return null;

  const visible = people.slice(0, maxVisible);
  const overflow = Math.max(0, people.length - maxVisible);

  return (
    <div
      className={cn(
        "group/stack isolate inline-flex items-center -space-x-2 transition-[margin] duration-200 hover:space-x-0.5",
        className,
      )}
    >
      {visible.map((person) => (
        <Tooltip key={person.id} delayDuration={120}>
          <TooltipTrigger asChild>
            <Avatar className="size-7 ring-2 ring-background transition-transform duration-200 ease-out hover:z-10 hover:-translate-y-0.5">
              <AvatarFallback className="bg-surface-3 text-[10px] font-semibold text-foreground">
                {getInitials(person.name)}
              </AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            <span className="font-medium">{person.name}</span>
            {person.role ? (
              <span className="ml-1 text-muted-foreground capitalize">· {person.role}</span>
            ) : null}
          </TooltipContent>
        </Tooltip>
      ))}
      {overflow > 0 ? (
        <span className="inline-flex size-7 items-center justify-center rounded-full border border-border bg-muted font-mono text-[10px] font-semibold text-muted-foreground tabular ring-2 ring-background">
          +{overflow}
        </span>
      ) : null}
    </div>
  );
}
