import { CalendarRangeIcon } from "lucide-react";
import Link from "next/link";

import styles from "./project-schedule.module.css";

export type ScheduleRow = {
  id: string;
  name: string;
  owner: string | null;
  start: string | null;
  end: string | null;
  label: string;
  tone: "pine" | "amber" | "slate" | "rose" | "blue";
  href?: string;
};

const day = 86_400_000;
const dateLabel = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
function readDay(value: string | null) {
  if (!value || !/^\d{4}-\d\d-\d\d$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
    ? time / day
    : null;
}

export function ProjectSchedule({
  rows,
  reference,
  onSelect,
  active,
}: {
  rows: ScheduleRow[];
  reference?: string;
  onSelect?: (id: string) => void;
  active?: string;
}) {
  const items = rows.map((row) => {
    const start = readDay(row.start),
      end = readDay(row.end);
    return { row, start, end, valid: start !== null && end !== null && end >= start };
  });
  const days = items.flatMap(({ start, end, valid }) =>
    valid && start !== null && end !== null ? [start, end] : [],
  );
  const left = Math.min(...days);
  const span = Math.max(6, Math.ceil((Math.max(...days) - left + 1) / 6) * 6);
  const marker = readDay(reference ?? null);
  const percent = (d: number) => ((d - left) * 100) / span;
  const format = (d: number) => dateLabel.format(d * day);
  if (!days.length)
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Add a start and target date to a project to see it on the timeline.
      </p>
    );
  return (
    <div className={styles.schedule}>
      <div className={styles.heading}>
        <span className="inline-flex items-center gap-2">
          <CalendarRangeIcon size={15} />
          Project
        </span>
        <div className={styles.scale}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i}>{format(left + (i * span) / 6)}</span>
          ))}
        </div>
      </div>
      <div className="relative">
        {marker !== null && marker >= left && marker < left + span && (
          <div className={styles.marker} aria-hidden>
            <span style={{ left: percent(marker) + "%" }} />
          </div>
        )}
        {items.map(({ row, start, end, valid }) => {
          const owner = row.owner?.trim();
          const initials = owner
            ?.split(/\s+/)
            .slice(0, 2)
            .map((name) => Array.from(name)[0])
            .join("")
            .toUpperCase();
          const range =
            valid && start !== null && end !== null
              ? format(start) + " – " + format(end)
              : end !== null
                ? "Target " + format(end)
                : "Dates pending";
          const description = [
            row.name,
            row.label,
            owner,
            valid ? row.start + " to " + row.end : range,
          ]
            .filter(Boolean)
            .join(", ");
          const content = (
            <>
              <span className={styles.title}>
                <span className="truncate">{row.name || "Untitled project"}</span>
                {initials && (
                  <span aria-label={owner} title={owner} className={styles.owner}>
                    {initials}
                  </span>
                )}
              </span>
              <span className={styles.track}>
                {valid && start !== null && end !== null ? (
                  <span
                    className={styles.period}
                    style={{
                      left: percent(start) + "%",
                      width: ((end - start + 1) * 100) / span + "%",
                    }}
                  >
                    <span>{row.label}</span>
                  </span>
                ) : (
                  <span className="px-2 text-xs text-muted-foreground">{range}</span>
                )}
              </span>
            </>
          );
          const attrs = {
            className: styles.row,
            "data-tone": row.tone,
            "aria-label": description,
            title: description,
          };
          return row.href ? (
            <Link key={row.id} {...attrs} href={row.href}>
              {content}
            </Link>
          ) : (
            <button
              key={row.id}
              type="button"
              aria-pressed={active === row.id}
              onClick={() => onSelect?.(row.id)}
              {...attrs}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}
