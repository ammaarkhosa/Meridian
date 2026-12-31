"use client";

import {
  AlertCircleIcon,
  FileTextIcon,
  GlobeIcon,
  Loader2Icon,
  LockIcon,
  PanelRightOpenIcon,
  PlusIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

import { DissolveSearchInput } from "@/components/motion/operational-craft";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/site";
import { type DocumentStatus, type DocumentVisibility } from "@/db/schema/governance";
import { createDocumentAction } from "@/features/governance/actions";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  createDocumentSchema,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUS_META,
} from "@/lib/validations/governance";
import { type DocumentListItem } from "@/server/services/document.service";

export type GovernanceProjectOption = { id: string; key: string; name: string };

type DocumentsLibraryProps = {
  organizationId: string;
  workspaceSlug: string;
  canWrite: boolean;
  documents: DocumentListItem[];
  projects: GovernanceProjectOption[];
};

export function DocumentsLibrary({
  organizationId,
  workspaceSlug,
  canWrite,
  documents,
  projects,
}: DocumentsLibraryProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | DocumentStatus>("all");
  const [inspectDocId, setInspectDocId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState("__none__");
  const [category, setCategory] = useState<string>("General");
  const [visibility, setVisibility] = useState<DocumentVisibility>("internal");
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (statusFilter === "all" && d.status === "archived") return false;
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (projectFilter !== "all") {
        if (projectFilter === "__workspace__" && d.projectId !== null) return false;
        if (projectFilter !== "__workspace__" && d.projectId !== projectFilter) return false;
      }
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.projectName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [documents, projectFilter, query, statusFilter]);

  const inspectedDoc = useMemo(
    () => documents.find((d) => d.id === inspectDocId) ?? null,
    [documents, inspectDocId],
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = createDocumentSchema.safeParse({
      organizationId,
      projectId: projectId === "__none__" ? null : projectId,
      title,
      category,
      status: "draft",
      visibility,
      content,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check document details.");
      return;
    }

    setPending(true);
    try {
      const res = await createDocumentAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setError(res.error.message);
        setPending(false);
        return;
      }
      toast.success(`Created "${res.data.title}" (v1)`);
      setTitle("");
      setContent("");
      setCreateOpen(false);
      setPending(false);
      router.push(routes.workspaceDocument(workspaceSlug, res.data.id));
      router.refresh();
    } catch {
      setError("Could not create document.");
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Documents</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Specs, proposals, SOWs, and deliverables with immutable version history.
          </p>
        </div>

        {canWrite ? (
          <Button
            onClick={() => {
              setError(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon />
            New document
          </Button>
        ) : null}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "all", label: "All active" },
              { key: "draft", label: "Draft" },
              { key: "in_review", label: "In review" },
              { key: "approved", label: "Approved" },
              { key: "archived", label: "Archived" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                statusFilter === tab.key
                  ? "border-brand/40 bg-brand/10 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DissolveSearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search documents..."
            className="w-full basis-full sm:w-56 sm:flex-none"
          />

          <Select value={projectFilter} onValueChange={setProjectFilter}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All scopes</SelectItem>
              <SelectItem value="__workspace__">Workspace-wide</SelectItem>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.key} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Documents table */}
      <div className="meridian-cockpit-card overflow-x-auto rounded-xl border bg-card">
        {documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <FileTextIcon className="size-5 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium">No documents yet</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              Create your first SOW, proposal, architecture brief, or client deliverable with full
              version history.
            </p>
            {canWrite ? (
              <Button size="sm" className="mt-4" onClick={() => setCreateOpen(true)}>
                <PlusIcon />
                Create document
              </Button>
            ) : null}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-muted-foreground">
            No documents match the current filters.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Document</TableHead>
                <TableHead className="hidden md:table-cell">Scope</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Visibility</TableHead>
                <TableHead className="hidden lg:table-cell">Version</TableHead>
                <TableHead className="text-right">Updated</TableHead>
                <TableHead className="w-10 text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((doc) => {
                const statusMeta = DOCUMENT_STATUS_META[doc.status];
                const isSelected = inspectDocId === doc.id;
                return (
                  <TableRow
                    key={doc.id}
                    data-selected={isSelected ? "true" : undefined}
                    onClick={() => setInspectDocId(doc.id)}
                    className="meridian-row-focus cursor-pointer"
                  >
                    <TableCell>
                      <Link
                        href={routes.workspaceDocument(workspaceSlug, doc.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="group block"
                      >
                        <p className="text-sm font-medium group-hover:text-brand">{doc.title}</p>
                        <p className="text-xs text-muted-foreground">{doc.category}</p>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden text-xs text-muted-foreground md:table-cell">
                      {doc.projectId && doc.projectKey ? (
                        <Link
                          href={routes.workspaceProject(workspaceSlug, doc.projectId)}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-foreground hover:underline"
                        >
                          <span className="font-mono">{doc.projectKey}</span> · {doc.projectName}
                        </Link>
                      ) : (
                        <span>Workspace</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="gap-1.5 font-normal">
                        <span
                          aria-hidden="true"
                          className={cn("size-1.5 rounded-full", statusMeta.dotClass)}
                        />
                        {statusMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <Badge variant="secondary" className="gap-1 font-normal">
                        {doc.visibility === "client_shared" ? (
                          <>
                            <GlobeIcon className="size-3" />
                            Client shared
                          </>
                        ) : (
                          <>
                            <LockIcon className="size-3" />
                            Internal
                          </>
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground tabular lg:table-cell">
                      v{doc.currentVersionNumber}
                    </TableCell>
                    <TableCell className="text-right text-xs text-muted-foreground tabular">
                      <p>{formatShortDate(doc.updatedAt)}</p>
                      {doc.updatedByName ? (
                        <p className="text-[11px]">{doc.updatedByName}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectDocId(doc.id);
                        }}
                        aria-label={`Inspect ${doc.title}`}
                        title="Open document inspector"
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

      {/* Twenty-style Slide-Over Document Inspector */}
      {inspectedDoc ? (
        <RecordSidePanel
          key={inspectedDoc.id}
          open={Boolean(inspectedDoc)}
          onOpenChange={(open) => !open && setInspectDocId(null)}
          recordKey={`v${inspectedDoc.currentVersionNumber}`}
          title={inspectedDoc.title}
          subtitle={`${inspectedDoc.category}${inspectedDoc.projectKey ? ` · ${inspectedDoc.projectKey} (${inspectedDoc.projectName})` : " · Workspace-wide"}`}
          statusBadge={
            <Badge variant="outline" className="gap-1.5 font-normal">
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  DOCUMENT_STATUS_META[inspectedDoc.status].dotClass,
                )}
              />
              {DOCUMENT_STATUS_META[inspectedDoc.status].label}
            </Badge>
          }
          fullHref={routes.workspaceDocument(workspaceSlug, inspectedDoc.id)}
          fullLabel="Open editor"
          tabs={[
            {
              id: "overview",
              label: "Metadata",
              content: (
                <div className="space-y-4">
                  <dl className="grid grid-cols-2 gap-3 rounded-xl border bg-surface-1/50 p-4 text-xs">
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Version</dt>
                      <dd className="mt-1 font-mono font-medium text-foreground tabular">
                        v{inspectedDoc.currentVersionNumber} (immutable history)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Visibility</dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {inspectedDoc.visibility === "client_shared"
                          ? "Client shared"
                          : "Internal only"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Last updated</dt>
                      <dd className="mt-1 font-mono text-foreground tabular">
                        {formatShortDate(inspectedDoc.updatedAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] text-muted-foreground uppercase">Updated by</dt>
                      <dd className="mt-1 font-medium text-foreground">
                        {inspectedDoc.updatedByName ?? "Team member"}
                      </dd>
                    </div>
                  </dl>
                  <Button asChild size="sm" className="w-full">
                    <Link
                      href={routes.workspaceDocument(workspaceSlug, inspectedDoc.id)}
                      onClick={() => setInspectDocId(null)}
                    >
                      <FileTextIcon />
                      Open document &amp; version history
                    </Link>
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ) : null}

      {/* Create Document Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>New document</DialogTitle>
            <DialogDescription>
              Draft a new document (starts at v1). Every subsequent content edit creates an
              immutable version snapshot.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="doc-title">Title</Label>
              <Input
                id="doc-title"
                placeholder="Statement of Work — Phase 1 Discovery"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={pending}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="doc-project">Project</Label>
                <Select value={projectId} onValueChange={setProjectId} disabled={pending}>
                  <SelectTrigger id="doc-project" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Workspace-wide</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.key} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-category">Category</Label>
                <Select value={category} onValueChange={setCategory} disabled={pending}>
                  <SelectTrigger id="doc-category" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-vis">Visibility</Label>
                <Select
                  value={visibility}
                  onValueChange={(v) => setVisibility(v as DocumentVisibility)}
                  disabled={pending}
                >
                  <SelectTrigger id="doc-vis" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="internal">Internal only</SelectItem>
                    <SelectItem value="client_shared">Client shared</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="doc-content">Content</Label>
              <Textarea
                id="doc-content"
                rows={8}
                placeholder="Write deliverables, scope terms, meeting notes, or technical specifications..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                disabled={pending}
                className="font-mono text-xs leading-relaxed"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2Icon className="animate-spin" /> : <FileTextIcon />}
                Create document
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
