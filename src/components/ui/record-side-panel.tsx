"use client";

import { ArrowUpRightIcon, XIcon } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { Dialog as RadixDialog } from "radix-ui";
import { type ReactNode, useState } from "react";

import { CopyKeyBadge } from "@/components/motion/operational-craft";
import { transitions } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type RecordSidePanelTab = {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
};

type RecordSidePanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordKey: string;
  title: string;
  subtitle?: string;
  statusBadge?: ReactNode;
  fullHref: string;
  fullLabel?: string;
  headerExtra?: ReactNode;
  tabs: RecordSidePanelTab[];
  footer?: ReactNode;
};

/**
 * Twenty CRM-inspired context-preserving slide-over Record Side Panel.
 * Opens cleanly from the right on desktop (and bottom sheet on mobile with
 * drag-to-dismiss handle) so operators inspect, advance, and copy record data
 * without losing table scroll or filter context.
 */
export function RecordSidePanel({
  open,
  onOpenChange,
  recordKey,
  title,
  subtitle,
  statusBadge,
  fullHref,
  fullLabel = "Open full record",
  headerExtra,
  tabs,
  footer,
}: RecordSidePanelProps) {
  const [activeTabId, setActiveTabId] = useState<string>(tabs[0]?.id ?? "");
  const resolvedTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/28 backdrop-blur-[1.5px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <RadixDialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88svh] w-full flex-col overflow-hidden rounded-t-2xl border-t bg-background shadow-md outline-none md:inset-y-0 md:right-0 md:left-auto md:max-h-svh md:w-[490px] md:rounded-t-none md:border-t-0 md:border-l"
        >
          {/* Mobile drag-to-dismiss grip */}
          <motion.div
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 70 || info.velocity.y > 320) {
                onOpenChange(false);
              }
            }}
            className="flex cursor-grab justify-center pt-2.5 pb-1 active:cursor-grabbing md:hidden"
          >
            <span className="h-1 w-10 rounded-full bg-border" aria-hidden="true" />
          </motion.div>

          {/* Uniform Twenty / ERPNext Record Header */}
          <div className="border-b bg-surface-1/75 px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <CopyKeyBadge value={recordKey} />
                {statusBadge}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2.5 text-xs">
                  <Link href={fullHref} onClick={() => onOpenChange(false)}>
                    <span>{fullLabel}</span>
                    <ArrowUpRightIcon className="size-3" />
                  </Link>
                </Button>
                <RadixDialog.Close asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="size-8 text-muted-foreground hover:text-foreground"
                    aria-label="Close record inspector"
                  >
                    <XIcon className="size-4" />
                  </Button>
                </RadixDialog.Close>
              </div>
            </div>

            <RadixDialog.Title className="mt-3 text-base leading-snug font-semibold tracking-tight text-foreground">
              {title}
            </RadixDialog.Title>
            {subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p> : null}

            {headerExtra ? <div className="mt-3">{headerExtra}</div> : null}

            {/* Horizontal browser-style record tabs */}
            {tabs.length > 1 ? (
              <div
                role="tablist"
                aria-label="Record sections"
                className="mt-4 -mb-4 flex items-center gap-1 overflow-x-auto"
              >
                {tabs.map((tab) => {
                  const selected = resolvedTab?.id === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTabId(tab.id)}
                      className={cn(
                        "relative inline-flex cursor-pointer items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors",
                        selected
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span>{tab.label}</span>
                      {typeof tab.count === "number" ? (
                        <span className="rounded-xs bg-muted px-1 py-0.25 font-mono text-[10px] text-muted-foreground tabular">
                          {tab.count}
                        </span>
                      ) : null}
                      {selected ? (
                        <motion.span
                          layoutId="record-panel-active-tab"
                          transition={transitions.spring}
                          className="absolute inset-x-0 bottom-0 h-0.5 bg-brand"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Scrollable tab body */}
          <div className="flex-1 overflow-y-auto px-5 py-4">{resolvedTab?.content}</div>

          {footer ? (
            <div className="border-t bg-surface-1/60 px-5 py-3 pb-safe">{footer}</div>
          ) : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
