import { Skeleton } from "@/components/ui/skeleton";

export default function RootLoading() {
  return (
    <div className="meridian-shimmer flex min-h-svh flex-col bg-background">
      <div className="flex h-14 items-center justify-between border-b px-6">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-36" />
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-4 px-6 py-16">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-11 w-full max-w-xl" />
        <Skeleton className="h-5 w-full max-w-md" />
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
