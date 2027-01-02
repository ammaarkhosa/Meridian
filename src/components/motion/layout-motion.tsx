"use client";

import { domAnimation, LazyMotion } from "motion/react";
import { type ReactNode } from "react";

// Layout projection and drag are only needed inside the workspace and product tour.
// If the split chunk is offline, keep basic transitions and keyboard controls usable.
const loadLayout = () =>
  import("./layout-features").then(
    (mod) => mod.default,
    () => domAnimation,
  );

export function LayoutMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadLayout} strict>
      {children}
    </LazyMotion>
  );
}
