"use client";

import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";

import { transitions } from "@/components/motion/tokens";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDateTime, getInitials } from "@/lib/format";

export type ActivityFeedEntry = {
  id: string;
  actorName: string;
  summary: string;
  action: string;
  createdAt: string;
};

/**
 * Effect #02 (Live Order / Activity Feed): Capped, motion-choreographed
 * chronological stream with AnimatePresence + layout continuity.
 */
export function LiveActivityFeed({ events }: { events: ActivityFeedEntry[] }) {
  const reduced = useReducedMotion();
  if (events.length === 0) {
    return (
      <div className="px-5 py-10 text-center text-sm text-muted-foreground">
        No activity recorded yet.
      </div>
    );
  }

  return (
    <ul className="divide-y">
      <AnimatePresence initial={false}>
        {events.map((event, idx) => (
          <m.li
            key={event.id}
            layout
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              ...transitions.base,
              delay: reduced ? 0 : Math.min(idx * 0.025, 0.15),
            }}
            className="meridian-row-focus flex items-start gap-3 px-5 py-3"
          >
            <Avatar className="mt-0.5 size-7 shrink-0">
              <AvatarFallback className="bg-surface-3 text-[10px] font-medium">
                {getInitials(event.actorName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground">
                <span className="font-medium">{event.actorName}</span>{" "}
                <span className="text-muted-foreground">{event.summary}</span>
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-xs border bg-surface-1 px-1.5 py-0.25 font-mono text-[10px]">
                  {event.action}
                </span>
                <span>·</span>
                <span className="font-mono text-[11px] tabular">
                  {formatDateTime(new Date(event.createdAt))}
                </span>
              </div>
            </div>
          </m.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
