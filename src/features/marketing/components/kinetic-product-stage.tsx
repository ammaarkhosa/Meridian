"use client";

import {
  BadgeCheckIcon,
  BriefcaseBusinessIcon,
  CalendarRangeIcon,
  CheckCircle2Icon,
  FileTextIcon,
  FolderKanbanIcon,
  GlobeIcon,
  LockIcon,
  PlayIcon,
  PauseIcon,
  SearchIcon,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useState, useEffect, useRef } from "react";

import { SuccessCheck } from "@/components/motion/micro-interactions";
import { NumberRoll } from "@/components/motion/number-roll";
import { StageChevronBar } from "@/components/motion/operational-craft";
import { transitions } from "@/components/motion/tokens";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProjectSchedule, type ScheduleRow } from "@/components/ui/project-schedule";
import { cn } from "@/lib/utils";

const portfolio: ScheduleRow[] = [
  {
    id: "ALP",
    name: "Alpine identity",
    owner: "Mira Shah",
    start: "2026-06-01",
    end: "2026-06-14",
    tone: "pine",
    label: "Brand guidelines",
  },
  {
    id: "VTX",
    name: "Vertex Robotics",
    owner: "Alex Rivera",
    start: "2026-06-06",
    end: "2026-06-24",
    tone: "blue",
    label: "Website development",
  },
  {
    id: "KST",
    name: "Kestrel Bio",
    owner: "Amy Chen",
    start: "2026-06-11",
    end: "2026-06-26",
    tone: "amber",
    label: "Usability testing",
  },
  {
    id: "NTH",
    name: "Northstar Energy",
    owner: "Leo Park",
    start: "2026-06-16",
    end: "2026-07-06",
    tone: "rose",
    label: "Launch campaign",
  },
  {
    id: "QAT",
    name: "Quantum Atlas",
    owner: "Nina Wren",
    start: "2026-06-25",
    end: "2026-07-12",
    tone: "pine",
    label: "Platform rollout",
  },
];

const tabs = [
  { id: "timeline", label: "Timeline", icon: CalendarRangeIcon },
  { id: "delivery", label: "Board", icon: FolderKanbanIcon },
  { id: "crm", label: "Pipeline", icon: BriefcaseBusinessIcon },
  { id: "portal", label: "Sign-off", icon: BadgeCheckIcon },
  { id: "search", label: "Search", icon: SearchIcon },
] as const;
type StageScene = (typeof tabs)[number]["id"];

type DemoTaskCol = "in_progress" | "in_review" | "done";
type DemoDealStage = "qualified" | "proposal" | "negotiation" | "won";

type DemoTask = {
  key: string;
  title: string;
  meta: string;
  col: DemoTaskCol;
};

type DemoDeal = {
  code: string;
  name: string;
  contact: string;
  value: number;
  stage: DemoDealStage;
};

const INITIAL_TASKS: DemoTask[] = [
  {
    key: "MRD-41",
    title: "Finalize Q4 migration runbook",
    meta: "High · Due Dec 28",
    col: "in_progress",
  },
  {
    key: "MRD-44",
    title: "Configure client SSO assertion mapping",
    meta: "Urgent · 2/3 subtasks",
    col: "in_progress",
  },
  {
    key: "MRD-39",
    title: "Phase 2 architecture specification",
    meta: "Approval pending · v3",
    col: "in_review",
  },
  {
    key: "MRD-35",
    title: "Baseline Neon pooler & search indexes",
    meta: "Done · 4h 30m billable",
    col: "done",
  },
];

const INITIAL_DEALS: DemoDeal[] = [
  {
    code: "VTX",
    name: "Vertex Robotics",
    contact: "Elena Rostova",
    value: 62000,
    stage: "proposal",
  },
  {
    code: "KST",
    name: "Kestrel Bio",
    contact: "Dr. Lin Wei",
    value: 94000,
    stage: "negotiation",
  },
  {
    code: "NTH",
    name: "Northstar Energy",
    contact: "Claire Vance",
    value: 120000,
    stage: "won",
  },
];

const CRM_STAGES: Array<{ value: DemoDealStage; label: string }> = [
  { value: "qualified", label: "Qualified" },
  { value: "proposal", label: "Proposal" },
  { value: "negotiation", label: "Negotiation" },
  { value: "won", label: "Won" },
];

const NEXT_COL: Record<DemoTaskCol, DemoTaskCol> = {
  in_progress: "in_review",
  in_review: "done",
  done: "in_progress",
};

const searchRecords = [
  ...portfolio.map((p) => ({ key: p.id, name: p.name, detail: p.label, owner: p.owner })),
  ...INITIAL_TASKS.map((t) => ({
    key: t.key,
    name: t.title,
    detail: t.meta,
    owner: "Alex Rivera",
  })),
  {
    key: "QAT-42",
    name: "Configure SSO assertion mapping",
    detail: "Quantum Atlas · Urgent",
    owner: "Nina Wren",
  },
  {
    key: "v3",
    name: "Architecture Specification",
    detail: "Quantum Atlas · Client review",
    owner: "Alex Rivera",
  },
];

function SearchDemo() {
  const [term, setTerm] = useState("Quantm");
  const [selection, setSelection] = useState("");
  const query = term.toLowerCase().trim().slice(0, 100);
  const results = searchRecords.filter((r) => {
    const text = [r.name, r.key, r.detail, r.owner].join(" ").toLowerCase();
    let index = 0;
    for (const char of text) if (query[index] === char) index++;
    return index === query.length;
  });
  const selected = results.find((r) => r.key === selection) ?? results[0];
  return (
    <div className="mx-auto max-w-3xl">
      <label className="flex items-center gap-3 border-b pb-3">
        <SearchIcon size={18} className="text-brand" />
        <input
          type="search"
          aria-label="Demo search input"
          className="min-w-0 flex-1 text-base"
          value={term}
          maxLength={100}
          onChange={(e) => {
            setTerm(e.target.value);
            setSelection("");
          }}
          placeholder="Search sample records"
        />
      </label>
      {selected ? (
        <div className="grid gap-5 py-4 md:grid-cols-2">
          <div className="max-h-60 overflow-auto">
            {results.map((r) => (
              <button
                type="button"
                key={r.key}
                onClick={() => setSelection(r.key)}
                aria-pressed={r === selected}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg p-2 text-left text-sm hover:bg-muted aria-pressed:bg-accent"
              >
                <span>{r.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{r.key}</span>
              </button>
            ))}
          </div>
          <div
            aria-live="polite"
            className="space-y-2 border-t py-4 md:border-t-0 md:border-l md:pl-6"
          >
            <span className="font-mono text-xs text-brand">{selected.key}</span>
            <h3 className="font-semibold">{selected.name}</h3>
            <p className="text-sm text-muted-foreground">{selected.detail}</p>
            <p className="text-sm">Lead · {selected.owner}</p>
          </div>
        </div>
      ) : (
        <p role="status" className="py-6 text-sm">
          No sample records match.{" "}
          <button className="text-brand underline" onClick={() => setTerm("")}>
            Clear search
          </button>
        </p>
      )}
    </div>
  );
}

export function KineticProductStage() {
  const [scene, setScene] = useState<StageScene>("timeline");
  const [selectedId, setSelectedId] = useState("");
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [deals, setDeals] = useState(INITIAL_DEALS);
  const [selectedDealCode, setSelectedDealCode] = useState("VTX");
  const [portalMode, setPortalMode] = useState<"internal" | "client">("internal");
  const [approvedDoc, setApprovedDoc] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [visible, setVisible] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const stopAutoplay = () => setAutoplay(false);
  const selected = portfolio.find((row) => row.id === selectedId);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!autoplay || !visible || reduced) return;
    const advance = window.setTimeout(() => {
      const index = tabs.findIndex((tab) => tab.id === scene);
      setScene(tabs[(index + 1) % tabs.length].id);
    }, 4600);
    const action = window.setTimeout(() => {
      if (scene === "timeline") setSelectedId("VTX");
      if (scene === "delivery")
        setTasks((prev) =>
          prev.map((t) => (t.key === "MRD-44" ? { ...t, col: NEXT_COL[t.col] } : t)),
        );
      if (scene === "crm")
        setDeals((prev) =>
          prev.map((d) =>
            d.code === selectedDealCode
              ? { ...d, stage: d.stage === "won" ? "proposal" : "won" }
              : d,
          ),
        );
      if (scene === "portal") {
        setPortalMode("client");
        setApprovedDoc(true);
      }
    }, 1500);
    return () => {
      window.clearTimeout(advance);
      window.clearTimeout(action);
    };
  }, [autoplay, visible, scene, reduced, selectedDealCode]);
  function handleCycleTask(key: string) {
    stopAutoplay();
    setTasks((prev) => prev.map((t) => (t.key === key ? { ...t, col: NEXT_COL[t.col] } : t)));
  }
  function handleAdvanceDeal(code: string, stage: DemoDealStage) {
    stopAutoplay();
    setDeals((prev) => prev.map((d) => (d.code === code ? { ...d, stage } : d)));
  }
  const activeDeal = deals.find((d) => d.code === selectedDealCode) ?? deals[0];
  const wonTotal = deals.filter((d) => d.stage === "won").reduce((sum, d) => sum + d.value, 0);
  const doneCount = tasks.filter((t) => t.col === "done").length;
  return (
    <div ref={ref} className="overflow-hidden rounded-2xl bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-3 sm:px-5 sm:py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-brand text-xs font-semibold text-brand-foreground">
            NS
          </span>
          <div>
            <p className="text-sm font-semibold">Northstar Studio</p>
            <p className="text-xs text-muted-foreground">Sample workspace</p>
          </div>
        </div>
        <div
          role="group"
          aria-label="Demo views"
          className="order-last flex w-full justify-between gap-0.5 md:order-none md:w-auto md:gap-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={scene === tab.id}
              onClick={() => {
                stopAutoplay();
                setScene(tab.id);
              }}
              className="relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:text-brand sm:flex-none sm:flex-row sm:gap-1.5 sm:px-2 sm:text-[13px] md:min-h-9 lg:px-3"
            >
              {scene === tab.id && (
                <m.span
                  layoutId="demo-view"
                  transition={reduced ? transitions.instant : transitions.base}
                  className="absolute inset-0 rounded-lg bg-brand/10"
                />
              )}
              <tab.icon className="size-4" />
              {tab.label}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="motion-reduce:hidden"
          onClick={() => setAutoplay((v) => !v)}
          aria-pressed={autoplay}
        >
          {autoplay ? <PauseIcon /> : <PlayIcon />}
          {autoplay ? "Pause tour" : "Play tour"}
        </Button>
      </div>
      <div onFocusCapture={stopAutoplay} onPointerDown={stopAutoplay}>
        {scene === "timeline" ? (
          <>
            <ProjectSchedule
              rows={portfolio}
              active={selectedId}
              onSelect={setSelectedId}
              reference="2026-06-15"
            />
            <div
              className="flex min-h-14 flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px] text-muted-foreground sm:px-5"
              aria-live="polite"
            >
              {selected ? (
                <>
                  <span className="font-medium text-foreground">
                    {selected.name} · {selected.label}
                  </span>
                  <span>
                    {selected.owner} · {selected.start} – {selected.end}
                  </span>
                </>
              ) : (
                <>
                  <span>Choose a project to see its lead and dates.</span>
                  <span className="font-medium">June – July 2026</span>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="min-h-[390px] p-4 sm:p-6">
            {scene === "delivery" && (
              <p className="mb-4 text-sm text-muted-foreground">
                <NumberRoll value={doneCount} /> of {tasks.length} complete. Select a task to move
                it to the next stage.
              </p>
            )}
            {scene === "crm" && (
              <p className="mb-4 text-sm text-muted-foreground">
                Won proposals ·{" "}
                <NumberRoll
                  value={wonTotal}
                  format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }}
                />
              </p>
            )}
            <AnimatePresence mode="wait" initial={false}>
              {scene === "search" ? (
                <SearchDemo key="search" />
              ) : scene === "delivery" ? (
                <m.div
                  key="scene-delivery"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={reduced ? transitions.instant : transitions.base}
                  className="grid grid-cols-1 gap-3 md:grid-cols-3"
                >
                  {(
                    [
                      { id: "in_progress", label: "In progress", dot: "bg-info" },
                      { id: "in_review", label: "In review", dot: "bg-warning" },
                      { id: "done", label: "Done", dot: "bg-success" },
                    ] as const
                  ).map((col) => {
                    const items = tasks.filter((t) => t.col === col.id);
                    return (
                      <div key={col.id} className="space-y-2 rounded-xl border bg-surface-1/60 p-3">
                        <div className="flex items-center justify-between px-1">
                          <span className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className={cn("size-2 rounded-full", col.dot)} />
                            {col.label}
                          </span>
                          <span className="font-mono text-[11px] text-muted-foreground tabular">
                            {items.length}
                          </span>
                        </div>
                        {items.map((item) => (
                          <m.button
                            key={item.key}
                            layout
                            transition={transitions.spring}
                            type="button"
                            onClick={() => handleCycleTask(item.key)}
                            className="block w-full cursor-pointer rounded-lg border bg-card p-3 text-left transition-colors hover:border-brand/50"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {item.key}
                              </span>
                              <span className="text-[10px] font-medium text-brand">Advance</span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-foreground">{item.title}</p>
                            <p className="mt-1.5 text-[11px] text-muted-foreground">{item.meta}</p>
                          </m.button>
                        ))}
                      </div>
                    );
                  })}
                </m.div>
              ) : scene === "crm" ? (
                <m.div
                  key="scene-crm"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={reduced ? transitions.instant : transitions.base}
                  className="grid grid-cols-1 gap-4 lg:grid-cols-12"
                >
                  {/* Left account list */}
                  <div className="divide-y overflow-hidden rounded-xl border bg-surface-1/40 lg:col-span-5">
                    {deals.map((deal) => {
                      const selected = deal.code === activeDeal.code;
                      return (
                        <button
                          key={deal.code}
                          type="button"
                          onClick={() => {
                            stopAutoplay();
                            setSelectedDealCode(deal.code);
                          }}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors",
                            selected ? "bg-brand/10" : "hover:bg-muted/50",
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {deal.code}
                              </span>
                              <span className="truncate text-xs font-semibold text-foreground">
                                {deal.name}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {deal.contact}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono text-xs font-semibold text-foreground tabular">
                              ${deal.value.toLocaleString("en-US")}
                            </p>
                            <p className="text-[10px] text-muted-foreground capitalize">
                              {deal.stage}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Right Twenty-style inline inspector with Odoo stage chevrons */}
                  <div className="space-y-4 rounded-xl border bg-card p-4 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {activeDeal.code}
                          </Badge>
                          <h3 className="text-sm font-semibold">{activeDeal.name}</h3>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Stakeholder: {activeDeal.contact} · Choose a stage to update the deal
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular">
                        ${activeDeal.value.toLocaleString("en-US")}
                      </span>
                    </div>

                    <StageChevronBar
                      stages={CRM_STAGES}
                      currentStage={activeDeal.stage}
                      onSelect={(next) => handleAdvanceDeal(activeDeal.code, next)}
                    />

                    <div className="grid grid-cols-3 gap-3 rounded-lg border bg-surface-1/60 p-3 text-xs">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Billing</p>
                        <p className="mt-0.5 font-medium">Retainer · USD</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Portal</p>
                        <p className="mt-0.5 font-medium">Scoped access</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase">Audit log</p>
                        <p className="mt-0.5 font-mono text-[11px] text-success">Synced</p>
                      </div>
                    </div>
                  </div>
                </m.div>
              ) : (
                <m.div
                  key="scene-portal"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={reduced ? transitions.instant : transitions.base}
                  className="space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      Choose whose view to preview.
                    </span>
                    <div className="flex items-center gap-1 rounded-lg border bg-surface-1 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          stopAutoplay();
                          setPortalMode("internal");
                        }}
                        className={cn(
                          "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          portalMode === "internal"
                            ? "bg-card text-foreground shadow-2xs"
                            : "text-muted-foreground",
                        )}
                      >
                        Internal Team
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopAutoplay();
                          setPortalMode("client");
                        }}
                        className={cn(
                          "cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          portalMode === "client"
                            ? "bg-card text-foreground shadow-2xs"
                            : "text-muted-foreground",
                        )}
                      >
                        External Client
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2.5 rounded-xl border bg-surface-1/40 p-4">
                      <span className="text-xs font-semibold">Threaded Task Notes</span>
                      <AnimatePresence initial={false}>
                        {portalMode === "internal" ? (
                          <m.div
                            key="internal-note"
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={reduced ? transitions.instant : transitions.base}
                            className="overflow-hidden"
                          >
                            <div className="rounded-lg border border-warning/40 bg-warning/8 p-3 text-xs">
                              <div className="flex items-center justify-between">
                                <span className="font-medium">Alex Rivera (Manager)</span>
                                <Badge variant="outline" className="gap-1 text-[10px]">
                                  <LockIcon className="size-2.5" />
                                  Internal only
                                </Badge>
                              </div>
                              <p className="mt-1.5 text-muted-foreground">
                                Reserve 8h buffer before quoting Phase 2 integration work.
                              </p>
                            </div>
                          </m.div>
                        ) : null}
                      </AnimatePresence>
                      <div className="rounded-lg border bg-card p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Alex Rivera (Manager)</span>
                          <Badge variant="outline" className="gap-1 text-[10px]">
                            <GlobeIcon className="size-2.5" />
                            Client-shared
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-muted-foreground">
                          Architecture Specification v3 is uploaded and ready for client sign-off.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 rounded-xl border bg-surface-1/40 p-4">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <FileTextIcon className="size-3.5 text-brand" />
                          Document Sign-Off
                        </span>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          v3
                        </Badge>
                      </div>
                      <div className="rounded-lg border bg-card p-3.5 text-xs">
                        <p className="font-semibold text-foreground">
                          Approve Phase 2 Architecture Specification
                        </p>
                        <p className="mt-1 leading-relaxed text-muted-foreground">
                          Approving locks the linked document status and appends a timestamped audit
                          record.
                        </p>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                          {approvedDoc ? (
                            <SuccessCheck label="Version 3 approved" />
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                stopAutoplay();
                                setApprovedDoc(true);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-brand-foreground transition-transform active:scale-[0.97]"
                            >
                              <BadgeCheckIcon className="size-3.5" />
                              Approve version 3
                            </button>
                          )}
                          {portalMode === "client" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-success">
                              <CheckCircle2Icon className="size-3" />
                              Internal notes hidden
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}
