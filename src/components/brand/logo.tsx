import { cn } from "@/lib/utils";

export function Logo({
  className,
  withWordmark = true,
}: {
  className?: string;
  withWordmark?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <svg
        viewBox="0 0 32 26"
        className="h-6 w-7 shrink-0 text-brand"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M0 24 9.5 2h5L5 24zm8.6 0 9.5-22h5L13.6 24zm8.6 0 7.3-17L32 24h-5.3l-2.2-5.3-2.2 5.3z" />
      </svg>
      {withWordmark ? (
        <span className="text-xl font-semibold tracking-[-0.035em]">Meridian</span>
      ) : (
        <span className="sr-only">Meridian</span>
      )}
    </span>
  );
}
