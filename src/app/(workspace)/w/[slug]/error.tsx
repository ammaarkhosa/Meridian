"use client";

import { AlertTriangleIcon, RotateCcwIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";

export default function WorkspaceError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border bg-muted/50">
        <AlertTriangleIcon className="size-4 text-warning" />
      </div>
      <h2 className="mt-4 text-base font-semibold tracking-tight">
        Unable to load this workspace view
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
        Check your connection and try again.{error.digest ? ` Reference: ${error.digest}` : ""}
      </p>
      <div className="mt-5 flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={retry}>
          <RotateCcwIcon />
          Retry
        </Button>
        <Button asChild size="sm">
          <Link href={routes.home}>Return home</Link>
        </Button>
      </div>
    </div>
  );
}
