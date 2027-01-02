"use client";

import { useDragControls, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { Dialog } from "radix-ui";
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type ResponsiveDialogProps = {
  children: ReactNode;
  variant: "search" | "record";
  onDismiss: () => void;
  initialFocus?: RefObject<HTMLInputElement | null>;
};

// Render inside Dialog.Portal so the listeners and gesture state live only as long as the dialog.
export function ResponsiveDialog({
  children,
  variant,
  onDismiss,
  initialFocus,
}: ResponsiveDialogProps) {
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const element = panel.current;
    if (!viewport || !element) return;
    // On phones the software keyboard can shrink the visual viewport without changing dvh.
    function syncViewport() {
      if (!viewport || !element || viewport.scale !== 1) return;
      element.style.setProperty("--sheet-height", viewport.height + "px");
      const inset = window.innerHeight - viewport.height - viewport.offsetTop;
      element.style.setProperty("--sheet-inset", Math.max(0, inset) + "px");
    }
    syncViewport();
    viewport.addEventListener("resize", syncViewport);
    viewport.addEventListener("scroll", syncViewport);
    return () => {
      viewport.removeEventListener("resize", syncViewport);
      viewport.removeEventListener("scroll", syncViewport);
    };
  }, []);

  return (
    <Dialog.Content
      asChild
      aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        opener.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (initialFocus?.current) {
          event.preventDefault();
          initialFocus.current.focus({ preventScroll: true });
        }
      }}
      onCloseAutoFocus={(event) => {
        if (
          !opener.current?.isConnected ||
          document.querySelector('[role="dialog"][data-state="open"]')
        )
          return;
        event.preventDefault();
        opener.current.focus({ preventScroll: true });
      }}
    >
      <m.div
        ref={panel}
        data-panel={variant}
        drag="y"
        dragControls={controls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragMomentum={false}
        dragElastic={{ top: 0, bottom: reduced ? 0 : 0.75 }}
        dragTransition={{ bounceStiffness: 625, bounceDamping: 50 }}
        onDragEnd={(_, { offset, velocity }) => {
          if (offset.y > 88 || (offset.y > 32 && velocity.y > 450)) onDismiss();
        }}
        className={cn(
          "fixed inset-x-0 bottom-[var(--sheet-inset,0px)] z-50 flex max-h-[min(92dvh,calc(var(--sheet-height,100dvh)-0.75rem))] flex-col overflow-hidden rounded-t-2xl border-t shadow-md outline-none max-md:pb-safe",
          variant === "search"
            ? "h-[min(80dvh,36rem)] bg-popover text-popover-foreground md:inset-x-auto md:top-[min(11dvh,3rem)] md:bottom-auto md:left-1/2 md:h-auto md:max-h-[min(560px,86dvh)] md:w-[calc(100vw-2rem)] md:max-w-3xl md:-translate-x-1/2 md:rounded-xl md:border"
            : "bg-background md:inset-y-0 md:right-0 md:left-auto md:max-h-dvh md:w-[490px] md:rounded-none md:border-t-0 md:border-l",
        )}
      >
        <div
          data-sheet-grip=""
          aria-hidden="true"
          onPointerDown={(event) => {
            if (event.isPrimary && event.button === 0) controls.start(event);
          }}
          className="flex h-9 shrink-0 cursor-grab touch-none items-center justify-center select-none active:cursor-grabbing md:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-muted-foreground/40" />
        </div>
        {children}
      </m.div>
    </Dialog.Content>
  );
}
