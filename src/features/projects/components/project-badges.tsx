import {
  AlertCircleIcon,
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  MinusIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { type ProjectHealth, type ProjectPriority, type ProjectStatus } from "@/db/schema/projects";
import { cn } from "@/lib/utils";
import {
  PROJECT_HEALTH_META,
  PROJECT_PRIORITY_META,
  PROJECT_STATUS_META,
} from "@/lib/validations/project";

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant="secondary">{PROJECT_STATUS_META[status].label}</Badge>;
}

/**
 * Urgency & health encoded with both semantic OKLCH color AND explicit icon + word
 * (WCAG 1.4.1 / Polish Tip #14 — never color alone).
 */
export function ProjectHealthBadge({ health }: { health: ProjectHealth }) {
  const meta = PROJECT_HEALTH_META[health];
  const icon =
    health === "on_track" ? (
      <CheckCircle2Icon className="size-3 text-success" aria-hidden="true" />
    ) : health === "at_risk" ? (
      <AlertTriangleIcon className="size-3 text-warning" aria-hidden="true" />
    ) : (
      <AlertCircleIcon className="size-3 text-destructive" aria-hidden="true" />
    );

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 font-normal",
        health === "off_track" && "border-destructive/40 text-destructive",
        health === "at_risk" && "border-warning/45 text-foreground",
      )}
    >
      {icon}
      {meta.label}
    </Badge>
  );
}

export function ProjectPriorityBadge({ priority }: { priority: ProjectPriority }) {
  const icon =
    priority === "urgent" ? (
      <AlertCircleIcon className="size-3 text-destructive" aria-hidden="true" />
    ) : priority === "high" ? (
      <ArrowUpIcon className="size-3 text-warning" aria-hidden="true" />
    ) : priority === "low" ? (
      <ArrowDownIcon className="size-3 text-muted-foreground" aria-hidden="true" />
    ) : (
      <MinusIcon className="size-3 text-muted-foreground" aria-hidden="true" />
    );

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 font-normal",
        priority === "urgent" && "border-destructive/40 text-destructive",
        priority === "high" && "border-warning/50 text-foreground",
      )}
    >
      {icon}
      {PROJECT_PRIORITY_META[priority].label}
    </Badge>
  );
}
