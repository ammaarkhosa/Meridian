"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { type ReactNode } from "react";

import { NetworkStatusBanner } from "@/components/network-status-banner";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <NuqsAdapter>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        {/* Respect the OS "reduce motion" setting for every Motion animation. */}
        <MotionConfig reducedMotion="user">
          <LazyMotion features={domAnimation} strict>
            <TooltipProvider delayDuration={300}>
              <NetworkStatusBanner />
              {children}
              <Toaster position="bottom-right" />
            </TooltipProvider>
          </LazyMotion>
        </MotionConfig>
      </ThemeProvider>
    </NuqsAdapter>
  );
}
