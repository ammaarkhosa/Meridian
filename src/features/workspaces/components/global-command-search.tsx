"use client";

import { Command as CommandPrimitive } from "cmdk";
import {
  ArrowUpRightIcon,
  BadgeCheckIcon,
  BriefcaseBusinessIcon,
  Building2Icon,
  CheckSquareIcon,
  ClockIcon,
  FileTextIcon,
  FolderKanbanIcon,
  MonitorIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SunIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { Dialog as RadixDialog } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ShimmerText } from "@/components/motion/micro-interactions";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import {
  isWorkspacePath,
  readRecents,
  readSearchResults,
  type RecentEntry,
} from "@/lib/search-results";
import { formatDateTime } from "@/lib/format";
import {
  type GlobalSearchResponse,
  type SearchEntityType,
  type SearchResultItem,
} from "@/server/services/search.service";

import { type ShellWorkspace } from "./workspace-shell";

export type CommandNavEntry = {
  label: string;
  href: string;
  icon: typeof FolderKanbanIcon;
};

type GlobalCommandSearchProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUserId: string;
  workspace: ShellWorkspace;
  workspaces: ShellWorkspace[];
  navItems: CommandNavEntry[];
  onSwitchWorkspace: (workspace: ShellWorkspace) => void;
  onOpenCreateWorkspace: () => void;
  onSelectTheme: (theme: "light" | "dark" | "system") => void;
};

const ENTITY_META: Record<SearchEntityType, { label: string; icon: typeof FolderKanbanIcon }> = {
  project: { label: "Project", icon: FolderKanbanIcon },
  task: { label: "Task", icon: CheckSquareIcon },
  client: { label: "Client", icon: BriefcaseBusinessIcon },
  document: { label: "Document", icon: FileTextIcon },
  approval: { label: "Approval", icon: BadgeCheckIcon },
};

const EMPTY_GROUPS: GlobalSearchResponse["groups"] = {
  projects: [],
  tasks: [],
  clients: [],
  documents: [],
  approvals: [],
};

export function GlobalCommandSearch({
  currentUserId,
  open,
  onOpenChange,
  workspace,
  workspaces,
  navItems,
  onSwitchWorkspace,
  onOpenCreateWorkspace,
  onSelectTheme,
}: GlobalCommandSearchProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const reduced = useReducedMotion();

  const [query, setQuery] = useState("");
  const [dissolveGhost, setDissolveGhost] = useState<string | null>(null);
  const [response, setResponse] = useState<{
    results?: GlobalSearchResponse;
    error?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selectedValue, setSelectedValue] = useState<string>("");
  const recentKey =
    "meridian:recent-search:" + JSON.stringify([currentUserId, workspace.id, workspace.role]);
  const [recents, setRecents] = useState<RecentEntry[]>(() =>
    readRecents(recentKey, workspace.slug),
  );

  function saveRecent(entry: RecentEntry) {
    const next = [entry, ...recents.filter((r) => r.href !== entry.href)].slice(0, 5);
    setRecents(next);
    try {
      window.sessionStorage.setItem(recentKey, JSON.stringify(next));
    } catch {
      // In private browsing, keep visits only in this palette instance.
    }
  }

  const trimmedQuery = query.trim();
  const isQueryEligible = open && trimmedQuery.length >= 2;

  // Each effect owns the debounce and deadline. A cancelled request must never
  // publish data or an error over a newer query.
  useEffect(() => {
    if (!isQueryEligible) return;
    const controller = new AbortController();
    let deadline: number | undefined;
    const timer = window.setTimeout(async () => {
      const { signal } = controller;
      deadline = window.setTimeout(() => {
        controller.abort();
        setResponse({ error: "Search timed out. Check your connection and try again." });
      }, 10000);
      try {
        const params = new URLSearchParams({ workspaceId: workspace.id, q: trimmedQuery });
        const res = await fetch(`/api/search?${params}`, {
          signal,
          headers: { Accept: "application/json" },
          cache: "no-store",
          redirect: "error",
        });
        if (signal.aborted) return;
        if (!res.ok) {
          const error =
            res.status === 429
              ? "Too many searches. Wait a moment and try again."
              : res.status === 401
                ? "Your session expired. Sign in again to search."
                : "Search is temporarily unavailable.";
          setResponse({ error });
          return;
        }
        const data: unknown = await res.json();
        if (signal.aborted) return;
        const parsed = readSearchResults(data, trimmedQuery, workspace.slug);
        if (!parsed) {
          setResponse({ error: "Search returned unreadable results." });
          return;
        }
        setResponse({
          results: parsed.results,
          error: parsed.partial ? "Some results could not be displayed." : undefined,
        });
      } catch (err) {
        if (!signal.aborted) {
          setResponse({
            error:
              err instanceof SyntaxError
                ? "Search returned unreadable results."
                : "Search was interrupted. Check your connection.",
          });
        }
      } finally {
        window.clearTimeout(deadline);
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(deadline);
      controller.abort();
    };
  }, [isQueryEligible, trimmedQuery, workspace.id, workspace.slug, attempt]);

  const activeSearching = isQueryEligible && !response;
  const activeSearchError = isQueryEligible ? response?.error : null;
  const activeServerResults = isQueryEligible ? response?.results : null;

  function retrySearch() {
    setResponse(null);
    setAttempt((n) => n + 1);
    inputRef.current?.focus();
  }

  const handleClearWithDissolve = useCallback(() => {
    const previous = query;
    if (!previous) {
      inputRef.current?.focus();
      return;
    }
    if (!reduced) setDissolveGhost(previous);
    setQuery("");
    setResponse(null);
    inputRef.current?.focus();
  }, [query, reduced]);

  const normalizedQuery = query.trim().toLowerCase();

  // Layer 1 (0ms) client-side filtering of navigation & quick commands.
  const filteredNav = useMemo(() => {
    const base = [
      ...navItems,
      {
        label: "Profile & security",
        href: routes.workspaceProfile(workspace.slug),
        icon: UserIcon,
      },
    ];
    if (!normalizedQuery) return base;
    return base.filter((item) => item.label.toLowerCase().includes(normalizedQuery));
  }, [navItems, normalizedQuery, workspace.slug]);

  const filteredWorkspaces = useMemo(() => {
    if (!normalizedQuery) return workspaces;
    return workspaces.filter(
      (ws) =>
        ws.name.toLowerCase().includes(normalizedQuery) ||
        ws.slug.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery, workspaces]);

  const groups = activeServerResults?.groups ?? EMPTY_GROUPS;

  const flatServerItems = useMemo(() => {
    return [
      ...groups.projects,
      ...groups.tasks,
      ...groups.clients,
      ...groups.documents,
      ...groups.approvals,
    ];
  }, [groups]);

  const serverItemsByKey = useMemo(() => {
    const map = new Map<string, SearchResultItem>();
    for (const item of flatServerItems) {
      map.set(`record:${item.type}:${item.id}`, item);
    }
    return map;
  }, [flatServerItems]);

  const activePeekItem = useMemo(() => {
    const direct = serverItemsByKey.get(selectedValue);
    if (direct) return direct;
    return flatServerItems[0] ?? null;
  }, [flatServerItems, selectedValue, serverItemsByKey]);

  const hasServerResults = flatServerItems.length > 0;
  const showTheme =
    !normalizedQuery || "light dark system theme appearance".includes(normalizedQuery);
  const hasAnyMatches =
    showTheme ||
    hasServerResults ||
    filteredNav.length > 0 ||
    filteredWorkspaces.length > 0 ||
    (!normalizedQuery && recents.length > 0);

  function navigateToRecord(item: SearchResultItem) {
    navigateToHref(item.href, {
      id: `${item.type}:${item.id}`,
      title: item.title,
      subtitle: item.subtitle,
      href: item.href,
      badge: item.badge,
    });
  }

  function navigateToHref(href: string, recent?: RecentEntry) {
    if (!isWorkspacePath(href, workspace.slug)) return;
    if (recent) {
      saveRecent(recent);
    }
    onOpenChange(false);
    router.push(href);
  }

  const serverSections: Array<{
    key: keyof GlobalSearchResponse["groups"];
    heading: string;
    items: SearchResultItem[];
  }> = [
    { key: "projects", heading: "Projects", items: groups.projects },
    { key: "tasks", heading: "Tasks", items: groups.tasks },
    { key: "clients", heading: "Clients", items: groups.clients },
    { key: "documents", heading: "Documents", items: groups.documents },
    { key: "approvals", heading: "Approvals", items: groups.approvals },
  ];

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        {/* 0ms backdrop & dialog content — zero enter/exit latency on high-frequency Cmd+K */}
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <ResponsiveDialog
          variant="search"
          initialFocus={inputRef}
          onDismiss={() => onOpenChange(false)}
        >
          <RadixDialog.Title className="sr-only">
            Global workspace search and command palette
          </RadixDialog.Title>

          <CommandPrimitive
            shouldFilter={false}
            vimBindings={false}
            label="Search workspace"
            value={selectedValue}
            onValueChange={setSelectedValue}
            className="flex min-h-0 flex-1 flex-col md:flex-auto"
          >
            <div className="relative z-10 flex shrink-0 items-center gap-2 border-b px-3 pb-2 md:px-3.5 md:py-2.5">
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
              <div className="relative min-w-0 flex-1">
                <CommandPrimitive.Input
                  ref={inputRef}
                  value={query}
                  maxLength={100}
                  onValueChange={(value) => {
                    if (dissolveGhost) setDissolveGhost(null);
                    if (value.trim() !== trimmedQuery) setResponse(null);
                    setQuery(value);
                  }}
                  placeholder={dissolveGhost ? "" : "Search or jump to…"}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  className="h-11 w-full bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:h-8 md:text-sm"
                />

                {dissolveGhost && !reduced ? (
                  <m.span
                    key="dissolve-ghost"
                    initial={{ opacity: 0.7, x: 0 }}
                    animate={{ opacity: 0, x: -4 }}
                    onAnimationComplete={() => setDissolveGhost(null)}
                    transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 flex max-w-full items-center truncate text-sm text-muted-foreground"
                  >
                    {dissolveGhost}
                  </m.span>
                ) : null}
              </div>

              {activeSearching ? (
                <ShimmerText className="hidden text-xs md:inline-block">Searching…</ShimmerText>
              ) : null}

              {query ? (
                <button
                  type="button"
                  onClick={handleClearWithDissolve}
                  aria-label="Clear search query"
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-8"
                >
                  <XIcon className="size-3.5" />
                </button>
              ) : (
                <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground md:inline-block">
                  ESC
                </kbd>
              )}
              <RadixDialog.Close className="min-h-11 min-w-11 shrink-0 text-sm font-medium text-brand md:hidden">
                Cancel
              </RadixDialog.Close>
            </div>

            {activeSearchError ? (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 border-b border-destructive/25 bg-destructive/8 px-3.5 py-2 text-sm text-destructive"
              >
                <span>{activeSearchError}</span>
                <Button variant="outline" size="sm" type="button" onClick={retrySearch}>
                  Retry
                </Button>
              </div>
            ) : null}

            <div className="relative flex min-h-0 flex-auto divide-x">
              <CommandPrimitive.List
                aria-busy={activeSearching}
                className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-1.5"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none sticky top-0 z-10 h-1.5 meridian-scrim-top"
                />
                {!hasAnyMatches && !activeSearching && !activeSearchError ? (
                  <div className="px-4 py-10 text-center">
                    <p className="text-sm font-medium text-foreground">
                      No matches for &ldquo;{query.trim()}&rdquo;
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try a project key, task title, client name, or at least 2 characters for fuzzy
                      search.
                    </p>
                  </div>
                ) : null}

                {/* Live Neon PostgreSQL Grouped Results */}
                {serverSections.map((section) => {
                  if (section.items.length === 0) return null;
                  return (
                    <CommandPrimitive.Group
                      key={section.key}
                      heading={section.heading}
                      className="p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
                    >
                      {section.items.map((item) => {
                        const meta = ENTITY_META[item.type];
                        const Icon = meta.icon;
                        const itemKey = `record:${item.type}:${item.id}`;
                        return (
                          <CommandPrimitive.Item
                            key={itemKey}
                            value={itemKey}
                            onMouseEnter={() => setSelectedValue(itemKey)}
                            onSelect={() => navigateToRecord(item)}
                            className="flex min-h-11 cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Icon className="size-4 shrink-0 text-muted-foreground" />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-medium text-foreground">
                                  {item.title}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {item.subtitle}
                                </p>
                              </div>
                            </div>
                            <span className="max-w-[35%] shrink-0 truncate rounded-xs border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground capitalize">
                              {item.status}
                            </span>
                          </CommandPrimitive.Item>
                        );
                      })}
                    </CommandPrimitive.Group>
                  );
                })}

                {/* Recent visits for this account, workspace and role */}
                {!normalizedQuery && recents.length > 0 ? (
                  <CommandPrimitive.Group
                    heading="Recent"
                    className="p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {recents.map((entry) => (
                      <CommandPrimitive.Item
                        key={`recent:${entry.href}`}
                        value={`recent:${entry.href}`}
                        onSelect={() => navigateToHref(entry.href)}
                        className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ClockIcon className="size-3.5 shrink-0 text-muted-foreground" />
                          <span className="truncate text-[13px] font-medium">{entry.title}</span>
                          <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                            {entry.subtitle}
                          </span>
                        </div>
                        {entry.badge ? (
                          <span className="max-w-[35%] shrink-0 truncate font-mono text-[10px] text-muted-foreground">
                            {entry.badge}
                          </span>
                        ) : null}
                      </CommandPrimitive.Item>
                    ))}
                  </CommandPrimitive.Group>
                ) : null}

                {/* Static Navigation Routes (0ms) */}
                {filteredNav.length > 0 ? (
                  <CommandPrimitive.Group
                    heading="Navigation"
                    className="p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {filteredNav.map((item) => {
                      const Icon = item.icon;
                      return (
                        <CommandPrimitive.Item
                          key={`nav:${item.href}`}
                          value={`nav:${item.href}`}
                          onSelect={() =>
                            navigateToHref(item.href, {
                              id: `nav:${item.href}`,
                              title: item.label,
                              subtitle: workspace.name,
                              href: item.href,
                            })
                          }
                          className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                        >
                          <Icon className="size-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">{item.label}</span>
                        </CommandPrimitive.Item>
                      );
                    })}
                  </CommandPrimitive.Group>
                ) : null}

                {/* Workspaces & Theme (0ms when no query or matching query) */}
                {filteredWorkspaces.length > 0 ? (
                  <CommandPrimitive.Group
                    heading="Workspaces"
                    className="p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
                  >
                    {filteredWorkspaces.map((ws) => (
                      <CommandPrimitive.Item
                        key={`ws:${ws.id}`}
                        value={`ws:${ws.id}`}
                        onSelect={() => onSwitchWorkspace(ws)}
                        className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Building2Icon className="size-4 shrink-0 text-muted-foreground" />
                          <span className="truncate">{ws.name}</span>
                        </span>
                        {ws.id === workspace.id ? (
                          <span className="text-[11px] text-muted-foreground">Current</span>
                        ) : null}
                      </CommandPrimitive.Item>
                    ))}
                    {!normalizedQuery ? (
                      <CommandPrimitive.Item
                        value="action:create-workspace"
                        onSelect={() => {
                          onOpenChange(false);
                          onOpenCreateWorkspace();
                        }}
                        className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                      >
                        <PlusIcon className="size-4 shrink-0 text-muted-foreground" />
                        <span>Create new workspace</span>
                      </CommandPrimitive.Item>
                    ) : null}
                  </CommandPrimitive.Group>
                ) : null}

                {showTheme ? (
                  <CommandPrimitive.Group
                    heading="Appearance"
                    className="p-1 text-foreground **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-[11px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground"
                  >
                    <CommandPrimitive.Item
                      value="theme:light"
                      onSelect={() => {
                        onSelectTheme("light");
                        onOpenChange(false);
                      }}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                    >
                      <SunIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span>Light theme</span>
                    </CommandPrimitive.Item>
                    <CommandPrimitive.Item
                      value="theme:dark"
                      onSelect={() => {
                        onSelectTheme("dark");
                        onOpenChange(false);
                      }}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                    >
                      <MoonIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span>Dark theme</span>
                    </CommandPrimitive.Item>
                    <CommandPrimitive.Item
                      value="theme:system"
                      onSelect={() => {
                        onSelectTheme("system");
                        onOpenChange(false);
                      }}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground sm:min-h-9"
                    >
                      <MonitorIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span>System theme</span>
                    </CommandPrimitive.Item>
                  </CommandPrimitive.Group>
                ) : null}
                <div
                  aria-hidden="true"
                  className="pointer-events-none sticky bottom-0 z-10 h-1.5 meridian-scrim-bottom"
                />
              </CommandPrimitive.List>

              {/* Desktop Right-Side Record Peek Preview (Twenty pattern) */}
              {activePeekItem ? (
                <aside className="hidden w-[270px] shrink-0 flex-col justify-between gap-3 overflow-y-auto overscroll-contain bg-surface-1/70 p-4 md:flex">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        variant="secondary"
                        className="max-w-32 truncate font-mono text-[10px]"
                      >
                        {activePeekItem.badge}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground capitalize">
                        {ENTITY_META[activePeekItem.type].label}
                      </span>
                    </div>

                    <div>
                      <h3 className="line-clamp-3 text-sm leading-snug font-semibold text-foreground">
                        {activePeekItem.title}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {activePeekItem.subtitle}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-2.5 border-t pt-3 text-xs">
                      {activePeekItem.meta.map((field, index) => (
                        <div key={index} className="min-w-0">
                          <dt className="text-[10px] text-muted-foreground uppercase">
                            {field.label}
                          </dt>
                          <dd className="mt-0.5 truncate font-medium text-foreground capitalize">
                            {field.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="space-y-2.5 border-t pt-3">
                    <p className="font-mono text-[10px] text-muted-foreground tabular">
                      {activePeekItem.updatedAt
                        ? "Updated " + formatDateTime(new Date(activePeekItem.updatedAt))
                        : "Update date unavailable"}
                    </p>
                    <Button
                      size="sm"
                      className="w-full justify-between"
                      onClick={() => navigateToRecord(activePeekItem)}
                    >
                      <span>Open record</span>
                      <ArrowUpRightIcon className="size-3.5" />
                    </Button>
                  </div>
                </aside>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center justify-between border-t bg-surface-1/60 px-3.5 py-2 text-[11px] text-muted-foreground">
              <div className="hidden items-center gap-3 md:flex">
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border bg-background px-1 font-mono text-[10px]">↑↓</kbd>
                  Navigate
                </span>
                <span className="inline-flex items-center gap-1">
                  <kbd className="rounded border bg-background px-1 font-mono text-[10px]">↵</kbd>
                  Open
                </span>
                <span className="hidden items-center gap-1 sm:inline-flex">
                  <kbd className="rounded border bg-background px-1 font-mono text-[10px]">Esc</kbd>
                  Close
                </span>
              </div>
              <span className="min-w-0 truncate pr-2 md:hidden">{workspace.name}</span>
              <span role="status" className="shrink-0 text-xs tabular">
                {activeSearching
                  ? "Searching…"
                  : activeServerResults
                    ? `${activeServerResults.totalCount} live hit${activeServerResults.totalCount === 1 ? "" : "s"}`
                    : activeSearchError
                      ? ""
                      : "Commands"}
              </span>
            </div>
          </CommandPrimitive>
        </ResponsiveDialog>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
