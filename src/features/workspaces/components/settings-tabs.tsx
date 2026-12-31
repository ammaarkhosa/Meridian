"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { routes } from "@/config/site";
import { cn } from "@/lib/utils";

export function SettingsTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const items = [
    { label: "General", href: routes.workspaceSettings(slug), exact: true },
    { label: "Profile & Security", href: routes.workspaceProfile(slug), exact: false },
  ];

  return (
    <div className="flex items-center gap-1 border-b">
      {items.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "border-brand text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}
