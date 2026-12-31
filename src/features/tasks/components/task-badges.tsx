import { AlertCircleIcon, ArrowDownIcon, ArrowUpIcon, MinusIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { type MilestoneStatus, type TaskPriority, type TaskStatus } from "@/db/schema/tasks";
import { cn } from "@/lib/utils";
import {
  MILESTONE_STATUS_META,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from "@/lib/validations/task";

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const meta = TASK_STATUS_META[status];
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}

export function TaskPriorityBadge({
  priority,
  compact = false,
}: {
  priority: TaskPriority;
  compact?: boolean;
}) {
  const label = TASK_PRIORITY_META[priority].label;
  const icon =
    priority === "urgent" ? (
      <AlertCircleIcon className="size-3 text-destructive" />
    ) : priority === "high" ? (
      <ArrowUpIcon className="size-3 text-warning" />
    ) : priority === "low" ? (
      <ArrowDownIcon className="size-3 text-muted-foreground" />
    ) : (
      <MinusIcon className="size-3 text-muted-foreground" />
    );

  if (compact) {
    return (
      <span
        title={`Priority: ${label}`}
        className={cn(
          "inline-flex items-center gap-1 text-[11px]",
          priority === "urgent" ? "font-medium text-destructive" : "text-muted-foreground",
        )}
      >
        {icon}
        <span className="sr-only">{label}</span>
      </span>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 font-normal",
        priority === "urgent" && "border-destructive/40 text-destructive",
      )}
    >
      {icon}
      {label}
    </Badge>
  );
}

export function MilestoneStatusBadge({ status }: { status: MilestoneStatus }) {
  const meta = MILESTONE_STATUS_META[status];
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}
