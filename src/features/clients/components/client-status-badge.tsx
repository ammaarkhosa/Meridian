import { Badge } from "@/components/ui/badge";
import { type ClientStatus } from "@/db/schema/clients";
import { CLIENT_STATUS_META } from "@/lib/validations/client";
import { cn } from "@/lib/utils";

const DOT_STYLES: Record<"success" | "info" | "warning" | "muted", string> = {
  success: "bg-success",
  info: "bg-info",
  warning: "bg-warning",
  muted: "bg-muted-foreground/50",
};

export function ClientStatusBadge({ status }: { status: ClientStatus }) {
  const meta = CLIENT_STATUS_META[status];
  return (
    <Badge variant="outline" className="gap-1.5 font-normal">
      <span aria-hidden="true" className={cn("size-1.5 rounded-full", DOT_STYLES[meta.tone])} />
      {meta.label}
    </Badge>
  );
}
