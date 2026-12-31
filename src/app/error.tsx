"use client";

import { RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function GlobalSegmentError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-sm font-medium">Something went wrong</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        Try again. If the problem continues, contact support
        {error.digest ? ` with reference ${error.digest}` : ""}.
      </p>
      <Button variant="outline" size="sm" onClick={retry} className="mt-2">
        <RotateCcwIcon /> Try again
      </Button>
    </div>
  );
}
