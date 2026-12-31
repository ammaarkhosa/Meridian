import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-mono text-xs text-muted-foreground tabular">404</p>
      <p className="text-sm font-medium">This page could not be found</p>
      <Button asChild variant="outline" size="sm" className="mt-2">
        <Link href="/">Back to home</Link>
      </Button>
    </div>
  );
}
