"use client";

import { ArrowUpRightIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { Dialog as RadixDialog, Tabs } from "radix-ui";
import { type ReactNode } from "react";

import { CopyKeyBadge } from "@/components/motion/operational-craft";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";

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
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/28 backdrop-blur-[1.5px] data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <ResponsiveDialog variant="record" onDismiss={() => onOpenChange(false)}>
          <Tabs.Root
            key={recordKey}
            defaultValue={tabs[0]?.id}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            <div className="border-b bg-surface-1/75 px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <CopyKeyBadge value={recordKey} />
                  {statusBadge}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="gap-1 px-2.5 text-xs md:h-7"
                  >
                    <Link href={fullHref} onClick={() => onOpenChange(false)}>
                      <span>{fullLabel}</span>
                      <ArrowUpRightIcon className="size-3" />
                    </Link>
                  </Button>
                  <RadixDialog.Close asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-11 text-muted-foreground hover:text-foreground md:size-8"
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
                <Tabs.List
                  aria-label="Record sections"
                  className="mt-4 -mb-4 flex items-center gap-1 overflow-x-auto"
                >
                  {tabs.map((tab) => (
                    <Tabs.Trigger
                      key={tab.id}
                      value={tab.id}
                      className="relative inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 py-2 text-xs font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:-outline-offset-2 data-[state=active]:text-foreground data-[state=active]:shadow-[inset_0_-2px_var(--brand)] md:min-h-9"
                    >
                      <span>{tab.label}</span>
                      {typeof tab.count === "number" ? (
                        <span className="rounded-xs bg-muted px-1 py-0.25 font-mono text-[10px] text-muted-foreground tabular">
                          {tab.count}
                        </span>
                      ) : null}
                    </Tabs.Trigger>
                  ))}
                </Tabs.List>
              ) : null}
            </div>
            {tabs.map((tab) => (
              <Tabs.Content
                key={tab.id}
                value={tab.id}
                className="px-4 py-4 focus-visible:-outline-offset-2 sm:px-5"
              >
                {tab.content}
              </Tabs.Content>
            ))}
          </Tabs.Root>

          {footer ? <div className="border-t bg-surface-1/60 px-5 py-3">{footer}</div> : null}
        </ResponsiveDialog>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
