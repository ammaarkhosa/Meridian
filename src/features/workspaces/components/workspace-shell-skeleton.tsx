import { Skeleton } from "@/components/ui/skeleton";

export function WorkspaceShellSkeleton() {
  return (
    <div className="flex min-h-svh bg-background">
      <aside className="hidden w-[244px] shrink-0 border-r border-sidebar-border bg-sidebar p-3 md:block">
        <Skeleton className="h-9 w-full rounded-md" />
        <Skeleton className="mt-3 h-8 w-full rounded-md" />
        <div className="meridian-shimmer mt-6 space-y-2">
          <Skeleton className="h-7 w-full rounded-md" />
          <Skeleton className="h-7 w-full rounded-md" />
          <Skeleton className="h-7 w-4/5 rounded-md" />
          <Skeleton className="h-7 w-3/4 rounded-md" />
        </div>
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="flex h-13 items-center border-b px-6">
          <Skeleton className="h-4 w-44" />
        </div>
        <div className="mx-auto w-full max-w-6xl space-y-6 px-6 py-6">
          <Skeleton className="h-8 w-56" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
