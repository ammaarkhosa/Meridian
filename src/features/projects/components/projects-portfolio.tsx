"use client";

import {
  ArrowUpRightIcon,
  CalendarIcon,
  FolderKanbanIcon,
  LayoutGridIcon,
  ListIcon,
  PanelRightOpenIcon,
  PlusIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo, useState } from "react";

import {
  CopyKeyBadge,
  DissolveSearchInput,
  PinStarButton,
  SpotlightSurface,
  StageChevronBar,
} from "@/components/motion/operational-craft";
import { FilterChipBar } from "@/components/ui/affect-patterns";
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RecordSidePanel } from "@/components/ui/record-side-panel";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { routes } from "@/config/site";
import { type ProjectHealth, type ProjectStatus } from "@/db/schema/projects";
import { formatIsoDate, formatMoney, getInitials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PROJECT_HEALTH_META, PROJECT_HEALTH_VALUES } from "@/lib/validations/project";
import { type ProjectSummaryItem } from "@/server/services/project.service";

import { ProjectHealthBadge, ProjectPriorityBadge, ProjectStatusBadge } from "./project-badges";
import {
  ProjectForm,
  type ProjectFormClientOption,
  type ProjectFormMemberOption,
} from "./project-form";

const STATUS_VALUES = ["all", "planning", "active", "on_hold", "completed", "archived"] as const;
const HEALTH_VALUES = ["all", ...PROJECT_HEALTH_VALUES] as const;
const VIEW_VALUES = ["table", "grid"] as const;

const STATUS_TABS: Array<{ key: (typeof STATUS_VALUES)[number]; label: string }> = [
  { key: "all", label: "All active" },
  { key: "planning", label: "Planning" },
  { key: "active", label: "Active" },
  { key: "on_hold", label: "On hold" },
  { key: "completed", label: "Completed" },
  { key: "archived", label: "Archived" },
];

const PROJECT_LIFECYCLE_STAGES: Array<{ value: ProjectStatus; label: string }> = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "Active" },
  { value: "on_hold", label: "On hold" },
  { value: "completed", label: "Completed" },
];

function readPinnedIds(organizationId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`meridian:pinned-projects:${organizationId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

type ProjectsPortfolioProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  canViewClients: boolean;
  canViewFinance: boolean;
  currentUserId: string;
  canCreate: boolean;
  projects: ProjectSummaryItem[];
  clients: ProjectFormClientOption[];
  workspaceMembers: ProjectFormMemberOption[];
  initialNewOpen?: boolean;
  initialClientId?: string;
};

export function ProjectsPortfolio({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  canViewClients,
  canViewFinance,
  currentUserId,
  canCreate,
  projects,
  clients,
  workspaceMembers,
  initialNewOpen = false,
  initialClientId,
}: ProjectsPortfolioProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useQueryState(
    "status",
    parseAsStringLiteral(STATUS_VALUES).withDefault("all"),
  );
  const [healthFilter, setHealthFilter] = useQueryState(
    "health",
    parseAsStringLiteral(HEALTH_VALUES).withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [viewMode, setViewMode] = useQueryState(
    "view",
    parseAsStringLiteral(VIEW_VALUES).withDefault("table"),
  );
  const [createOpen, setCreateOpen] = useState(initialNewOpen && canCreate);
  const [inspectProjectId, setInspectProjectId] = useState<string | null>(null);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => readPinnedIds(organizationId));

  function togglePin(projectId: string) {
    setPinnedIds((prev) => {
      const next = prev.includes(projectId)
        ? prev.filter((id) => id !== projectId)
        : [projectId, ...prev];
      try {
        window.localStorage.setItem(
          `meridian:pinned-projects:${organizationId}`,
          JSON.stringify(next),
        );
      } catch {
        // Ignore storage restrictions.
      }
      return next;
    });
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pinnedSet = new Set(pinnedIds);

    return projects
      .filter((p) => {
        if (statusFilter === "all" && p.status === "archived") return false;
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (healthFilter !== "all" && p.health !== healthFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.key.toLowerCase().includes(q) ||
          (p.client?.name.toLowerCase().includes(q) ?? false) ||
          (p.lead?.name.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)));
  }, [healthFilter, pinnedIds, projects, query, statusFilter]);

  const inspectedProject = useMemo(
    () => projects.find((p) => p.id === inspectProjectId) ?? null,
    [inspectProjectId, projects],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track active engagements, health, delivery dates, budgets, and assigned teams.
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)} className="whitespace-nowrap">
            <PlusIcon />
            New project
          </Button>
        ) : null}
      </div>

      {/* Filters & view switcher (URL-persisted via nuqs) */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterChipBar
          ariaLabel="Filter projects by status"
          value={statusFilter}
          onChange={(next) => void setStatusFilter(next)}
          options={STATUS_TABS.map((t) => ({ value: t.key, label: t.label }))}
        />

        <div className="flex flex-wrap items-center gap-2">
          <DissolveSearchInput
            value={query}
            onChange={(next) => void setQuery(next)}
            placeholder="Search projects..."
            className="w-full basis-full sm:w-56 sm:flex-none"
          />

          <Select
            value={healthFilter}
            onValueChange={(v) => void setHealthFilter(v as "all" | ProjectHealth)}
          >
            <SelectTrigger className="h-8 w-32 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All health</SelectItem>
              {PROJECT_HEALTH_VALUES.map((h) => (
                <SelectItem key={h} value={h}>
                  {PROJECT_HEALTH_META[h].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex items-center rounded-md border bg-card p-0.5">
            <button
              type="button"
              onClick={() => void setViewMode("table")}
              aria-label="Table view"
              className={cn(
                "cursor-pointer rounded-xs p-1.5 transition-colors",
                viewMode === "table"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ListIcon className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void setViewMode("grid")}
              aria-label="Grid view"
              className={cn(
                "cursor-pointer rounded-xs p-1.5 transition-colors",
                viewMode === "grid"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutGridIcon className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Portfolio view */}
      {projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-16 text-center">
          <FolderKanbanIcon className="size-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No projects yet</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Create your first project to organize team assignments, budgets, and upcoming tasks and
            milestones.
          </p>
          {canCreate ? (
            <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
              <PlusIcon />
              Create first project
            </Button>
          ) : null}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          No projects match the selected filters.
        </div>
      ) : viewMode === "table" ? (
        <div className="meridian-cockpit-card overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-9" />
                <TableHead>Project</TableHead>
                <TableHead className="hidden md:table-cell">Client</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Health</TableHead>
                <TableHead className="hidden lg:table-cell">Lead &amp; Team</TableHead>
                <TableHead className="hidden sm:table-cell">Target</TableHead>
                <TableHead className="hidden text-right xl:table-cell">Budget</TableHead>
                <TableHead className="w-10 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((project) => {
                const isPinned = pinnedIds.includes(project.id);
                const isSelected = inspectProjectId === project.id;

                return (
                  <TableRow
                    key={project.id}
                    data-selected={isSelected ? "true" : undefined}
                    onClick={() => setInspectProjectId(project.id)}
                    className="meridian-row-focus cursor-pointer"
                  >
                    <TableCell className="pr-0">
                      <PinStarButton
                        pinned={isPinned}
                        onToggle={() => togglePin(project.id)}
                        label={isPinned ? `Unpin ${project.name}` : `Pin ${project.name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <CopyKeyBadge value={project.key} />
                        <Link
                          href={routes.workspaceProject(workspaceSlug, project.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="text-sm font-medium hover:text-brand hover:underline"
                        >
                          {project.name}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                      {canViewClients && project.client ? (
                        <Link
                          href={routes.workspaceClient(workspaceSlug, project.client.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-foreground hover:underline"
                        >
                          {project.client.name}
                        </Link>
                      ) : (
                        <span>{project.client?.name ?? "Internal"}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <ProjectStatusBadge status={project.status} />
                    </TableCell>
                    <TableCell>
                      <ProjectHealthBadge health={project.health} />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex items-center gap-2">
                        {project.memberPreview.length > 0 ? (
                          <AvatarGroup>
                            {project.memberPreview.slice(0, 3).map((m) => (
                              <Avatar key={m.userId} size="sm" title={m.name}>
                                <AvatarFallback className="text-[10px]">
                                  {getInitials(m.name)}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                            {project.memberCount > 3 ? (
                              <AvatarGroupCount>+{project.memberCount - 3}</AvatarGroupCount>
                            ) : null}
                          </AvatarGroup>
                        ) : project.lead ? (
                          <Avatar size="sm">
                            <AvatarFallback className="text-[10px]">
                              {getInitials(project.lead.name)}
                            </AvatarFallback>
                          </Avatar>
                        ) : null}
                        <span className="truncate text-xs text-muted-foreground">
                          {project.lead?.name ?? "Unassigned"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground tabular sm:table-cell">
                      {formatIsoDate(project.targetDate)}
                    </TableCell>
                    <TableCell className="hidden text-right font-mono text-xs font-medium tabular xl:table-cell">
                      {formatMoney(project.budgetCents, project.currency)}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectProjectId(project.id);
                        }}
                        aria-label={`Inspect ${project.name}`}
                        title="Open record inspector"
                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <PanelRightOpenIcon className="size-3.5" />
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((project) => {
            const isPinned = pinnedIds.includes(project.id);
            return (
              <SpotlightSurface
                key={project.id}
                className="group flex flex-col justify-between rounded-xl border bg-card p-5 transition-colors hover:border-brand/45"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <CopyKeyBadge value={project.key} />
                      <PinStarButton
                        pinned={isPinned}
                        onToggle={() => togglePin(project.id)}
                        label={isPinned ? `Unpin ${project.name}` : `Pin ${project.name}`}
                      />
                    </div>
                    <ProjectHealthBadge health={project.health} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectProjectId(project.id)}
                    className="mt-3 block w-full cursor-pointer text-left"
                  >
                    <h2 className="text-sm font-semibold group-hover:text-brand">{project.name}</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {project.client ? project.client.name : "Internal initiative"}
                    </p>
                    {project.description ? (
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {project.description}
                      </p>
                    ) : null}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <ProjectStatusBadge status={project.status} />
                    <ProjectPriorityBadge priority={project.priority} />
                  </div>
                  <span className="font-mono text-muted-foreground tabular">
                    {project.budgetCents !== null
                      ? formatMoney(project.budgetCents, project.currency, { compact: true })
                      : formatIsoDate(project.targetDate)}
                  </span>
                </div>
              </SpotlightSurface>
            );
          })}
        </div>
      )}

      {/* Twenty-style Slide-Over Project Record Inspector */}
      {inspectedProject ? (
        <RecordSidePanel
          key={inspectedProject.id}
          open={Boolean(inspectedProject)}
          onOpenChange={(open) => !open && setInspectProjectId(null)}
          recordKey={inspectedProject.key}
          title={inspectedProject.name}
          subtitle={
            inspectedProject.client
              ? `Client engagement · ${inspectedProject.client.name}`
              : "Internal workspace project"
          }
          statusBadge={<ProjectHealthBadge health={inspectedProject.health} />}
          fullHref={routes.workspaceProject(workspaceSlug, inspectedProject.id)}
          fullLabel="Open workspace"
          headerExtra={
            inspectedProject.status !== "archived" ? (
              <StageChevronBar
                stages={PROJECT_LIFECYCLE_STAGES}
                currentStage={inspectedProject.status}
              />
            ) : null
          }
          tabs={[
            {
              id: "overview",
              label: "Overview",
              content: (
                <div className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-surface-1/50 p-4 text-xs">
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Status</dt>
                      <dd className="mt-1">
                        <ProjectStatusBadge status={inspectedProject.status} />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Priority</dt>
                      <dd className="mt-1">
                        <ProjectPriorityBadge priority={inspectedProject.priority} />
                      </dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] text-muted-foreground uppercase">
                        <CalendarIcon className="size-3" />
                        Target date
                      </dt>
                      <dd className="mt-1 font-mono font-medium text-foreground tabular">
                        {formatIsoDate(inspectedProject.targetDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] text-muted-foreground uppercase">
                        <WalletIcon className="size-3" />
                        Budget
                      </dt>
                      <dd className="mt-1 font-mono font-medium text-foreground tabular">
                        {formatMoney(inspectedProject.budgetCents, inspectedProject.currency)}
                      </dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] text-muted-foreground uppercase">
                        <UsersIcon className="size-3" />
                        Project lead
                      </dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {inspectedProject.lead?.name ?? "Unassigned"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Team size</dt>
                      <dd className="mt-1 font-mono font-medium text-foreground tabular">
                        {inspectedProject.memberCount} member
                        {inspectedProject.memberCount === 1 ? "" : "s"}
                      </dd>
                    </div>
                  </dl>

                  {inspectedProject.description ? (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-foreground">Scope summary</h3>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {inspectedProject.description}
                      </p>
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              id: "shortcuts",
              label: "Quick links",
              content: (
                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      {
                        label: "Project tasks",
                        href: routes.workspaceProject(workspaceSlug, inspectedProject.id),
                      },
                      {
                        label: "Kanban board",
                        href: `${routes.workspaceProject(workspaceSlug, inspectedProject.id)}?tab=board`,
                      },
                      {
                        label: "Timeline and milestones",
                        href: `${routes.workspaceProject(workspaceSlug, inspectedProject.id)}?tab=milestones`,
                      },
                      ...(canViewClients && inspectedProject.client
                        ? [
                            {
                              label: `Client Account · ${inspectedProject.client.name}`,
                              href: routes.workspaceClient(
                                workspaceSlug,
                                inspectedProject.client.id,
                              ),
                            },
                          ]
                        : []),
                      {
                        label: "Project documents",
                        href: {
                          pathname: routes.workspaceDocuments(workspaceSlug),
                          query: { project: inspectedProject.id },
                        },
                      },
                      ...(canViewFinance
                        ? [
                            {
                              label: "Workspace budgets and expenses",
                              href: routes.workspaceBudgets(workspaceSlug),
                            },
                          ]
                        : []),
                    ].map((dest) => (
                      <Link
                        key={dest.label}
                        href={dest.href}
                        onNavigate={() => setInspectProjectId(null)}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-lg border bg-card px-3.5 py-2.5 font-medium wrap-anywhere text-foreground transition-colors hover:border-brand/45 hover:text-brand"
                      >
                        <span>{dest.label}</span>
                        <ArrowUpRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {/* Create Project Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>
              Define the project key, client, timeline, lead, and commercial settings.
            </DialogDescription>
          </DialogHeader>
          <ProjectForm
            organizationId={organizationId}
            workspaceSlug={workspaceSlug}
            workspaceCurrency={workspaceCurrency}
            currentUserId={currentUserId}
            clients={clients}
            workspaceMembers={workspaceMembers}
            defaultClientId={initialClientId}
            onSuccess={(created) => {
              setCreateOpen(false);
              router.push(routes.workspaceProject(workspaceSlug, created.id));
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
