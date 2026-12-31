"use client";

import {
  Building2Icon,
  KanbanIcon,
  ListIcon,
  MailIcon,
  PanelRightOpenIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
  CopyKeyBadge,
  DissolveSearchInput,
  StageChevronBar,
  triggerPeakEndConfetti,
} from "@/components/motion/operational-craft";
import { Badge } from "@/components/ui/badge";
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
import { type ClientPipelineStage, type ClientStatus } from "@/db/schema/clients";
import { updateClientPipelineAction } from "@/features/clients/actions";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CLIENT_PIPELINE_STAGE_META, CLIENT_PIPELINE_STAGE_VALUES } from "@/lib/validations/client";
import { type ClientListItem } from "@/server/services/client.service";

import { ClientForm } from "./client-form";
import { ClientStatusBadge } from "./client-status-badge";

const VIEW_VALUES = ["table", "pipeline"] as const;
const STATUS_VALUES = ["all", "active", "lead", "paused", "archived"] as const;

const STATUS_TABS: Array<{ key: (typeof STATUS_VALUES)[number]; label: string }> = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "lead", label: "Prospects" },
  { key: "paused", label: "Paused" },
  { key: "archived", label: "Archived" },
];

const ACTIVE_PIPELINE_CHEVRONS: Array<{ value: ClientPipelineStage; label: string }> = [
  { value: "lead", label: "Lead" },
  { value: "qualified", label: "Qualified" },
  { value: "proposal", label: "Proposal" },
  { value: "negotiation", label: "Negotiation" },
  { value: "won", label: "Won" },
];

type ClientsDirectoryProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  canManage: boolean;
  clients: ClientListItem[];
};

export function ClientsDirectory({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  canManage,
  clients,
}: ClientsDirectoryProps) {
  const router = useRouter();
  const [viewMode, setViewMode] = useQueryState(
    "view",
    parseAsStringLiteral(VIEW_VALUES).withDefault("table"),
  );
  const [statusFilter, setStatusFilter] = useQueryState(
    "status",
    parseAsStringLiteral(STATUS_VALUES).withDefault("all"),
  );
  const [query, setQuery] = useQueryState("q", parseAsString.withDefault(""));
  const [createOpen, setCreateOpen] = useState(false);
  const [busyClientId, setBusyClientId] = useState<string | null>(null);
  const [inspectClientId, setInspectClientId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === "all" && c.status === "archived") return false;
      if (statusFilter !== "all" && c.status !== (statusFilter as ClientStatus)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        (c.primaryContactName?.toLowerCase().includes(q) ?? false) ||
        (c.industry?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [clients, query, statusFilter]);

  const totalPipelineCents = useMemo(
    () =>
      filtered
        .filter((c) => c.pipelineStage !== "lost")
        .reduce((sum, c) => sum + (c.dealValueCents ?? 0), 0),
    [filtered],
  );

  const inspectedClient = useMemo(
    () => clients.find((c) => c.id === inspectClientId) ?? null,
    [clients, inspectClientId],
  );

  async function handleStageChange(client: ClientListItem, nextStage: ClientPipelineStage) {
    if (!canManage || client.pipelineStage === nextStage) return;
    setBusyClientId(client.id);
    try {
      const res = await updateClientPipelineAction(
        {
          organizationId,
          clientId: client.id,
          pipelineStage: nextStage,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        if (nextStage === "won") {
          triggerPeakEndConfetti();
        }
        toast.success(`Moved ${client.name} to ${CLIENT_PIPELINE_STAGE_META[nextStage].label}`);
        router.refresh();
      }
    } finally {
      setBusyClientId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Clients &amp; CRM Pipeline</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Client accounts, deal pipeline stages, billing contacts, and active engagements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => void setViewMode("table")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "table"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ListIcon className="size-3.5" />
              Directory
            </button>
            <button
              type="button"
              onClick={() => void setViewMode("pipeline")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                viewMode === "pipeline"
                  ? "bg-background text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <KanbanIcon className="size-3.5" />
              Pipeline
            </button>
          </div>

          {canManage ? (
            <Button size="sm" onClick={() => setCreateOpen(true)} className="whitespace-nowrap">
              <PlusIcon />
              New client
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filter bar (URL-persisted via nuqs + Input Clear with Dissolve) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => void setStatusFilter(tab.key)}
                className={cn(
                  "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "border-brand/40 bg-brand/10 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            );
          })}
          {totalPipelineCents > 0 ? (
            <Badge variant="outline" className="ml-1 font-mono text-[11px] tabular">
              Pipeline: {formatMoney(totalPipelineCents, workspaceCurrency)}
            </Badge>
          ) : null}
        </div>

        <DissolveSearchInput
          value={query}
          onChange={(next) => void setQuery(next)}
          placeholder="Search clients..."
          className="w-full sm:w-64"
        />
      </div>

      {viewMode === "pipeline" ? (
        /* Twenty CRM-inspired Pipeline Board */
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {CLIENT_PIPELINE_STAGE_VALUES.map((stage) => {
            const stageClients = filtered.filter((c) => c.pipelineStage === stage);
            const stageValueCents = stageClients.reduce(
              (sum, c) => sum + (c.dealValueCents ?? 0),
              0,
            );
            const meta = CLIENT_PIPELINE_STAGE_META[stage];

            return (
              <div
                key={stage}
                className="flex min-h-[260px] flex-col rounded-xl border bg-surface-1/60 p-2.5"
              >
                <div className="mb-2 space-y-0.5 px-1">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className={cn("size-2 rounded-full", meta.dotClass)} />
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground tabular">
                      {stageClients.length}
                    </span>
                  </div>
                  {stageValueCents > 0 ? (
                    <p className="font-mono text-[11px] text-muted-foreground tabular">
                      {formatMoney(stageValueCents, workspaceCurrency)}
                    </p>
                  ) : null}
                </div>

                <div className="flex-1 space-y-2">
                  {stageClients.length === 0 ? (
                    <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">
                      No accounts
                    </p>
                  ) : (
                    stageClients.map((client) => (
                      <div
                        key={client.id}
                        className="meridian-cockpit-card rounded-lg border bg-card p-3 transition-colors hover:border-brand/45"
                      >
                        <button
                          type="button"
                          onClick={() => setInspectClientId(client.id)}
                          className="block w-full cursor-pointer text-left"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {client.code}
                            </span>
                            {client.dealValueCents ? (
                              <span className="font-mono text-[11px] font-semibold tabular">
                                {formatMoney(
                                  client.dealValueCents,
                                  client.currency ?? workspaceCurrency,
                                )}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 truncate text-xs font-semibold hover:text-brand">
                            {client.name}
                          </p>
                          {client.primaryContactName ? (
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {client.primaryContactName}
                            </p>
                          ) : null}
                        </button>

                        {canManage ? (
                          <div className="mt-2 border-t pt-2">
                            <Select
                              value={client.pipelineStage}
                              disabled={busyClientId === client.id}
                              onValueChange={(v) =>
                                handleStageChange(client, v as ClientPipelineStage)
                              }
                            >
                              <SelectTrigger className="h-6 text-[10px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {CLIENT_PIPELINE_STAGE_VALUES.map((s) => (
                                  <SelectItem key={s} value={s}>
                                    {CLIENT_PIPELINE_STAGE_META[s].label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Directory table */
        <div className="meridian-cockpit-card overflow-x-auto rounded-xl border bg-card">
          {clients.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <Building2Icon className="size-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">No clients yet</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Add your first client account to link engagements, pipeline deals, and stakeholder
                contacts.
              </p>
              {canManage ? (
                <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
                  <PlusIcon />
                  Add first client
                </Button>
              ) : null}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted-foreground">
              No clients match the current filters.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden md:table-cell">Primary contact</TableHead>
                  <TableHead>Pipeline</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Projects</TableHead>
                  <TableHead className="hidden text-right lg:table-cell">Est. Value</TableHead>
                  <TableHead className="w-10 text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((client) => {
                  const isSelected = inspectClientId === client.id;
                  return (
                    <TableRow
                      key={client.id}
                      data-selected={isSelected ? "true" : undefined}
                      onClick={() => setInspectClientId(client.id)}
                      className="meridian-row-focus cursor-pointer"
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <CopyKeyBadge value={client.code} />
                          <Link
                            href={routes.workspaceClient(workspaceSlug, client.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="text-sm font-medium hover:text-brand hover:underline"
                          >
                            {client.name}
                          </Link>
                        </div>
                        {client.industry ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">{client.industry}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {client.primaryContactName || client.primaryContactEmail ? (
                          <div className="min-w-0">
                            <p className="truncate text-sm">{client.primaryContactName ?? "—"}</p>
                            {client.primaryContactEmail ? (
                              <p className="truncate text-xs text-muted-foreground">
                                {client.primaryContactEmail}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-xs">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              CLIENT_PIPELINE_STAGE_META[client.pipelineStage].dotClass,
                            )}
                          />
                          {CLIENT_PIPELINE_STAGE_META[client.pipelineStage].label}
                        </span>
                      </TableCell>
                      <TableCell>
                        <ClientStatusBadge status={client.status} />
                      </TableCell>
                      <TableCell className="hidden text-xs text-muted-foreground tabular sm:table-cell">
                        {client.projectCount === 0
                          ? "None"
                          : `${client.projectCount} (${client.activeProjectCount} active)`}
                      </TableCell>
                      <TableCell className="hidden text-right font-mono text-xs text-muted-foreground tabular lg:table-cell">
                        {client.dealValueCents
                          ? formatMoney(client.dealValueCents, client.currency ?? workspaceCurrency)
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectClientId(client.id);
                          }}
                          aria-label={`Inspect ${client.name}`}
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
          )}
        </div>
      )}

      {/* Twenty-style Slide-Over Client Inspector with live Odoo Stage Progression Chevrons */}
      {inspectedClient ? (
        <RecordSidePanel
          key={inspectedClient.id}
          open={Boolean(inspectedClient)}
          onOpenChange={(open) => !open && setInspectClientId(null)}
          recordKey={inspectedClient.code}
          title={inspectedClient.name}
          subtitle={inspectedClient.industry ?? "Client organization"}
          statusBadge={<ClientStatusBadge status={inspectedClient.status} />}
          fullHref={routes.workspaceClient(workspaceSlug, inspectedClient.id)}
          fullLabel="Open profile"
          headerExtra={
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Deal stage progression</span>
                {canManage ? <span>Click chevron to advance</span> : null}
              </div>
              <StageChevronBar
                stages={ACTIVE_PIPELINE_CHEVRONS}
                currentStage={inspectedClient.pipelineStage}
                disabled={!canManage || busyClientId === inspectedClient.id}
                onSelect={
                  canManage ? (next) => void handleStageChange(inspectedClient, next) : undefined
                }
              />
            </div>
          }
          tabs={[
            {
              id: "overview",
              label: "Fields",
              content: (
                <div className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-surface-1/50 p-4 text-xs">
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">
                        Est. Deal Value
                      </dt>
                      <dd className="mt-1 font-mono text-sm font-semibold text-foreground tabular">
                        {inspectedClient.dealValueCents
                          ? formatMoney(
                              inspectedClient.dealValueCents,
                              inspectedClient.currency ?? workspaceCurrency,
                            )
                          : "Unvalued"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Engagements</dt>
                      <dd className="mt-1 font-mono font-medium text-foreground tabular">
                        {inspectedClient.projectCount} total ({inspectedClient.activeProjectCount}{" "}
                        active)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">
                        Pipeline stage
                      </dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {CLIENT_PIPELINE_STAGE_META[inspectedClient.pipelineStage].label}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Currency</dt>
                      <dd className="mt-1 font-mono font-medium text-foreground">
                        {inspectedClient.currency ?? workspaceCurrency}
                      </dd>
                    </div>
                  </dl>
                </div>
              ),
            },
            {
              id: "contact",
              label: "Stakeholder",
              content: (
                <div className="space-y-3 rounded-xl border bg-surface-1/50 p-4 text-xs">
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Primary contact</p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {inspectedClient.primaryContactName ?? "No primary contact set"}
                    </p>
                  </div>
                  {inspectedClient.primaryContactEmail ? (
                    <a
                      href={`mailto:${inspectedClient.primaryContactEmail}`}
                      className="inline-flex items-center gap-1.5 font-mono text-xs text-brand hover:underline"
                    >
                      <MailIcon className="size-3.5" />
                      {inspectedClient.primaryContactEmail}
                    </a>
                  ) : null}
                  <div className="border-t pt-3">
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link
                        href={`${routes.workspaceProjects(workspaceSlug)}?new=1&client=${encodeURIComponent(inspectedClient.id)}`}
                        onClick={() => setInspectClientId(null)}
                      >
                        <PlusIcon />
                        Launch project for {inspectedClient.name}
                      </Link>
                    </Button>
                  </div>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {/* Create Client Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>New client account</DialogTitle>
            <DialogDescription>
              Store account identity, pipeline stage, stakeholder details, and billing preferences.
            </DialogDescription>
          </DialogHeader>
          <ClientForm
            organizationId={organizationId}
            workspaceSlug={workspaceSlug}
            workspaceCurrency={workspaceCurrency}
            onSuccess={(created) => {
              setCreateOpen(false);
              router.push(routes.workspaceClient(workspaceSlug, created.id));
              router.refresh();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
