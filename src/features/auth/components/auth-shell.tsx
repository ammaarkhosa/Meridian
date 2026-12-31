import Link from "next/link";
import { type ReactNode } from "react";

import { Logo } from "@/components/brand/logo";
import { FadeIn } from "@/components/motion/fade-in";
import { ThemeToggle } from "@/components/theme-toggle";
import { routes } from "@/config/site";

type AuthShellProps = {
  title: string;
  description: string;
  footer: ReactNode;
  children: ReactNode;
};

export function AuthShell({ title, description, footer, children }: AuthShellProps) {
  return (
    <div className="meridian-entry relative flex min-h-svh flex-col bg-surface-1">
      <header className="relative z-10 flex h-16 items-center justify-between border-b bg-background/90 px-6 backdrop-blur-xs">
        <Link href={routes.home} className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12">
        <FadeIn className="w-full max-w-[450px] rounded-2xl border bg-card px-6 py-8 sm:p-10">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>

          <div className="border-t pt-6">{children}</div>

          <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>

          <div className="mt-6 flex items-center justify-center gap-4 text-xs text-muted-foreground">
            <Link href={routes.privacyPolicy} className="hover:text-foreground hover:underline">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link href={routes.terms} className="hover:text-foreground hover:underline">
              Terms of Service
            </Link>
          </div>
        </FadeIn>
      </main>
    </div>
  );
}
