"use client";

import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { IconSwap } from "@/components/motion/micro-interactions";
import { durations, easings } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Reveal the selected theme from the trigger, with an instant fallback. */
export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  async function applyThemeWithFlood(nextTheme: string) {
    if (nextTheme === theme) return;

    if (
      !document.startViewTransition ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !triggerRef.current
    ) {
      setTheme(nextTheme);
      return;
    }

    const rect = triggerRef.current.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    let transition: ViewTransition;
    try {
      transition = document.startViewTransition(() => {
        // Capture the new palette only after React has applied the class change.
        flushSync(() => setTheme(nextTheme));
      });
    } catch {
      setTheme(nextTheme);
      return;
    }

    try {
      await transition.ready;
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: durations.slow * 1000,
          easing: `cubic-bezier(${easings.out.join(", ")})`,
          pseudoElement: "::view-transition-new(root)",
        },
      );
    } catch {
      // A newer selection can skip this transition. Never replay a stale theme.
    }
  }

  const activeIconKey = resolvedTheme ?? "system";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button ref={triggerRef} variant="ghost" size="icon" aria-label="Change theme">
          <IconSwap iconKey={activeIconKey}>
            <SunIcon className="size-4 dark:hidden" />
            <MoonIcon className="hidden size-4 dark:block" />
          </IconSwap>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuRadioGroup value={theme} onValueChange={applyThemeWithFlood}>
          <DropdownMenuRadioItem value="light">
            <SunIcon /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonIcon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <MonitorIcon /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
