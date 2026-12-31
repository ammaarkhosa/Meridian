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

export function ProjectHealthBadge({ health }: { health: ProjectHealth }) {
  const meta = PROJECT_HEALTH_META[health];
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", meta.dotClass)} />
      {meta.label}
    </Badge>
  );
}

export function ProjectPriorityBadge({ priority }: { priority: ProjectPriority }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-normal",
        priority === "urgent" && "border-destructive/40 text-destructive",
        priority === "high" && "border-warning/50 text-foreground",
      )}
    >
      {PROJECT_PRIORITY_META[priority].label}
    </Badge>
  );
}
