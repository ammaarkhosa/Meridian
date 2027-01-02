"use client";

import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { type ComponentProps, type ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";

import { transitions } from "./tokens";

/** Keep a pending status readable throughout its subtle opacity pulse. */
export function ShimmerText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("meridian-shimmer-text inline-block font-medium", className)}>
      {children}
    </span>
  );
}

/** Keep both icon states in the same fixed box while they cross-fade. */
export function IconSwap({
  iconKey,
  children,
  className,
}: {
  iconKey: string;
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <span className={cn("relative inline-flex size-4 items-center justify-center", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span
          key={iconKey}
          initial={reduced ? false : { opacity: 0, scale: 0.97, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.97, rotate: 8 }}
          transition={reduced ? transitions.instant : transitions.fast}
          className="inline-flex items-center justify-center"
        >
          {children}
        </m.span>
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
  const reduced = useReducedMotion();
  const activeLabel =
    state === "pending" ? pendingLabel : state === "success" ? successLabel : idleLabel;

  return (
    <Button
      disabled={disabled || state === "pending"}
      aria-label={activeLabel}
      aria-busy={state === "pending"}
      className={cn(
        "relative overflow-hidden whitespace-nowrap motion-safe:active:scale-[0.97]",
        className,
      )}
      {...props}
    >
      <span className="relative inline-grid place-items-center">
        {/* Measure all states without mounting the icons or exposing duplicate labels. */}
        <span
          aria-hidden="true"
          className={cn("invisible col-start-1 row-start-1", Boolean(idleIcon) && "pl-5.5")}
        >
          {idleLabel}
        </span>
        <span aria-hidden="true" className="invisible col-start-1 row-start-1">
          {pendingLabel}
        </span>
        <span
          aria-hidden="true"
          className={cn("invisible col-start-1 row-start-1", Boolean(successIcon) && "pl-6")}
        >
          {successLabel}
        </span>
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span
            key={state}
            initial={reduced ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={reduced ? transitions.instant : transitions.fast}
            className="col-start-1 row-start-1 inline-flex items-center justify-center gap-1.5"
          >
            {state === "idle" && idleIcon ? idleIcon : null}
            {state === "success" && successIcon ? successIcon : null}
            {state === "pending" ? (
              <ShimmerText className="text-current">{activeLabel}</ShimmerText>
            ) : (
              <span>{activeLabel}</span>
            )}
          </m.span>
        </AnimatePresence>
      </span>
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
  const reduced = useReducedMotion();
  return (
    <m.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={disabled || reduced ? undefined : { scale: 0.97 }}
      transition={transitions.spring}
      onClick={onToggle}
      className={cn(
        "relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45 pointer-coarse:after:absolute pointer-coarse:after:-inset-3.5",
        checked
          ? "border-success bg-success text-white"
          : "border-muted-foreground/45 bg-background hover:border-foreground/70",
        className,
      )}
    >
      <svg viewBox="0 0 12 12" fill="none" className="size-3" aria-hidden="true">
        <m.path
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
          transition={reduced ? transitions.instant : transitions.base}
        />
      </svg>
    </m.button>
  );
}

/**
 * Effect #7: Sequential SVG ring + tick draw paired with immediate aria-live status.
 */
export function SuccessCheck({ label, className }: { label?: string; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-1.5", className)}
    >
      <svg viewBox="0 0 20 20" fill="none" className="size-4.5 text-success" aria-hidden="true">
        <m.circle
          cx="10"
          cy="10"
          r="8"
          stroke="currentColor"
          strokeWidth={1.75}
          pathLength={1}
          strokeDasharray="1 2"
          initial={{ strokeDashoffset: 1 }}
          animate={{ strokeDashoffset: 0 }}
          transition={reduced ? transitions.instant : transitions.base}
        />
        <m.path
          d="M6.5 10.2L8.9 12.6L13.7 7.6"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray="1 2"
          initial={{ strokeDashoffset: 1 }}
          animate={{ strokeDashoffset: 0 }}
          transition={reduced ? transitions.instant : { ...transitions.base, delay: 0.06 }}
        />
      </svg>
      {label ? <span className="text-xs font-medium text-foreground">{label}</span> : null}
    </span>
  );
}

/** Lift the active avatar without moving adjacent controls or resizing the row. */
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
    <div className={cn("isolate inline-flex items-center -space-x-2", className)}>
      {visible.map((person) => (
        <Tooltip key={person.id} delayDuration={120}>
          <TooltipTrigger asChild>
            <Avatar
              tabIndex={0}
              role="img"
              aria-label={person.name}
              className="size-7 ring-2 ring-background transition-transform duration-150 ease-[var(--ease-out-quint)] hover:z-10 focus-visible:z-10 motion-safe:hover:-translate-y-0.5 motion-safe:focus-visible:-translate-y-0.5"
            >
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
