"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import Lenis from "lenis";
import { ArrowRightIcon, ArrowDownIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";

import { Logo } from "@/components/brand/logo";
import { ModuleErrorBoundary } from "@/components/module-error-boundary";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";

import { LayoutMotion } from "@/components/motion/layout-motion";
import { KineticProductStage } from "./kinetic-product-stage";
import styles from "./landing.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, CustomEase);

const capabilities = [
  [
    "Clients and proposals",
    "Move prospects through your pipeline, track proposal values and keep each client’s projects together.",
  ],
  [
    "Projects and tasks",
    "Plan milestones on a timeline, assign owners and move tasks across the board. Dependencies show what needs to happen first.",
  ],
  [
    "Time and budgets",
    "Start a timer or log hours by hand. Compare billable time and approved expenses with each project’s budget.",
  ],
  [
    "Team inbox",
    "Read requests and notifications together. Keep internal notes separate from the replies you share with clients.",
  ],
  [
    "Documents and approvals",
    "Share a version for review, collect a decision and keep earlier versions available for reference.",
  ],
  [
    "Reports and automation",
    "Follow delivery and spending over time, export records as CSV and set rules for repeat work.",
  ],
];

const protections = [
  [
    "Who can see a project?",
    "Owners, admins, managers, members and clients have different permissions. The client portal limits access to assigned projects and shared records.",
  ],
  [
    "How can I trace a change?",
    "The activity log records important actions and who took them. Document revisions keep a separate history, including restores.",
  ],
  [
    "How do I find a record?",
    "Press Ctrl or Command + K in a workspace. Search checks the records you can access and can match partial or misspelled names.",
  ],
  [
    "Can I work on my phone?",
    "Use the mobile navigation to open projects, tasks and search. You’ll need a connection to save changes.",
  ],
];

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const ease = CustomEase.create("meridian", "0.22,1,0.36,1");
        const title = root.current?.querySelector("h1");
        if (title)
          SplitText.create(title, {
            type: "lines",
            mask: "lines",
            autoSplit: true,
            onSplit: ({ lines }) =>
              gsap.from(lines, {
                yPercent: 90,
                opacity: 0.35,
                duration: 0.65,
                stagger: 0.04,
                ease,
              }),
          });
        gsap.from("[data-preview]", { y: 18, duration: 0.7, ease, clearProps: "transform" });
        gsap.utils.toArray<HTMLElement>("[data-chapter]").forEach((section) => {
          gsap.from(section.querySelectorAll("h2, details, li"), {
            y: 14,
            opacity: 0.5,
            stagger: { each: 0.03, amount: 0.15 },
            duration: 0.45,
            ease,
            clearProps: "opacity,transform",
            scrollTrigger: { trigger: section, start: "top 90%", once: true },
          });
        });
      });
      media.add("(prefers-reduced-motion: no-preference) and (pointer: fine)", () => {
        const lenis = new Lenis({
          lerp: 0.14,
          smoothWheel: true,
          anchors: true,
          allowNestedScroll: true,
        });
        const tick = (time: number) => lenis.raf(time * 1000);
        lenis.on("scroll", ScrollTrigger.update);
        gsap.ticker.add(tick);
        return () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
        };
      });
      return () => media.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className={styles.page}>
      <header className="sticky top-0 z-30 border-b bg-background/90 pt-safe backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-[1220px] items-center justify-between px-4 sm:px-8">
          <Link href={routes.home} className="inline-flex min-h-11 items-center">
            <Logo />
          </Link>
          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex"
          >
            <a href="#product-stage">Product tour</a>
            <a href="#capabilities">Features</a>
            <a href="#architecture">Security</a>
          </nav>
          <div className="flex items-center gap-1 sm:gap-3">
            <ThemeToggle />
            <Button asChild variant="ghost" className="h-10">
              <Link href={routes.signIn}>Sign in</Link>
            </Button>
            <Button asChild className="hidden h-10 px-4 sm:inline-flex">
              <Link href={routes.signUp}>Get started</Link>
            </Button>
          </div>
        </div>
      </header>
      <main>
        <div className={styles.map}>
          <div className={styles.hero}>
            <h1>From first brief to final sign-off.</h1>
            <p>
              Plan projects, track billable hours and get client approvals in one workspace built
              for service teams.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg" className="h-12 gap-2.5 px-5 text-[15px]">
                <Link href={routes.signUp}>
                  Create workspace <ArrowRightIcon />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-12 gap-2 px-5 text-[15px]">
                <a href="#product-stage">
                  Explore demo <ArrowDownIcon />
                </a>
              </Button>
            </div>
          </div>
          <section
            data-preview
            id="product-stage"
            className={styles.stage}
            aria-label="Interactive sample workspace"
          >
            <ModuleErrorBoundary moduleName="Project demo">
              <LayoutMotion>
                <KineticProductStage />
              </LayoutMotion>
            </ModuleErrorBoundary>
          </section>
        </div>
        <section id="capabilities" data-chapter className={styles.chapter}>
          <h2>How work moves through Meridian</h2>
          <ol>
            {capabilities.map(([label, detail]) => (
              <li key={label}>
                <h3>{label}</h3>
                <p>{detail}</p>
              </li>
            ))}
          </ol>
        </section>
        <section id="architecture" data-chapter className={styles.chapter}>
          <h2>Access and accountability</h2>
          <div>
            {protections.map(([label, detail]) => (
              <details key={label}>
                <summary>
                  {label}
                  <PlusIcon size={18} />
                </summary>
                <p>{detail}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t bg-surface-1 pb-safe">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-9 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <Link href={routes.home}>
            <Logo />
          </Link>
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-3">
            <Link href={routes.privacyPolicy}>Privacy policy</Link>
            <Link href={routes.terms}>Terms of service</Link>
            <Link href={routes.signIn}>Sign in</Link>
            <Link href={routes.signUp} className="font-medium text-foreground">
              Create workspace
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
