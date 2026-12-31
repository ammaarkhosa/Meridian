"use client";

import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BadgeCheckIcon,
  GlobeIcon,
  HistoryIcon,
  Loader2Icon,
  LockIcon,
  RotateCcwIcon,
  SaveIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/site";
import { type DocumentStatus, type DocumentVisibility } from "@/db/schema/governance";
import {
  deleteDocumentAction,
  restoreDocumentVersionAction,
  updateDocumentAction,
} from "@/features/governance/actions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUS_META,
  DOCUMENT_STATUS_VALUES,
  updateDocumentSchema,
} from "@/lib/validations/governance";
import { type DocumentDetail, type DocumentVersionItem } from "@/server/services/document.service";

type DocumentDetailViewProps = {
  organizationId: string;
  workspaceSlug: string;
  canRequestApproval: boolean;
  document: DocumentDetail;
};

export function DocumentDetailView({
  organizationId,
  workspaceSlug,
  canRequestApproval,
  document,
}: DocumentDetailViewProps) {
  const router = useRouter();
  const [title, setTitle] = useState(document.title);
  const [category, setCategory] = useState(document.category);
  const [status, setStatus] = useState<DocumentStatus>(document.status);
  const [visibility, setVisibility] = useState<DocumentVisibility>(document.visibility);
  const [content, setContent] = useState(document.content);
  const [changeSummary, setChangeSummary] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [selectedVersion, setSelectedVersion] = useState<DocumentVersionItem | null>(
    document.versions[0] ?? null,
  );
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const statusMeta = DOCUMENT_STATUS_META[document.status];

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!document.canEdit) return;
    setError(null);

    const parsed = updateDocumentSchema.safeParse({
      organizationId,
      documentId: document.id,
      title,
      category,
      status,
      visibility,
      content,
      changeSummary,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check document details.");
      return;
    }

    setSaving(true);
    try {
      const res = await updateDocumentAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setError(res.error.message);
        setSaving(false);
        return;
      }
      setChangeSummary("");
      toast.success(
        res.data.versionCreated
          ? `Saved revision v${res.data.versionNumber}`
          : "Document metadata updated",
      );
      setSaving(false);
      router.refresh();
    } catch {
      setError("Could not save document.");
      setSaving(false);
    }
  }

  async function handleRestore(version: DocumentVersionItem) {
    setRestoringId(version.id);
    try {
      const res = await restoreDocumentVersionAction(
        { organizationId, documentId: document.id, versionId: version.id },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        setTitle(version.title);
        setContent(version.content);
        toast.success(`Restored v${version.versionNumber} as v${res.data.versionNumber}`);
        router.refresh();
      }
    } finally {
      setRestoringId(null);
    }
  }

  async function handleDelete() {
    setDeleteOpen(false);
    const res = await deleteDocumentAction(
      { organizationId, documentId: document.id },
      workspaceSlug,
    );
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Deleted "${document.title}"`);
    router.push(routes.workspaceDocuments(workspaceSlug));
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={routes.workspaceDocuments(workspaceSlug)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" />
          Documents
        </Link>

        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                v{document.currentVersionNumber}
              </Badge>
              <h1 className="text-xl font-semibold tracking-tight">{document.title}</h1>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1.5 font-normal">
                <span className={cn("size-1.5 rounded-full", statusMeta.dotClass)} />
                {statusMeta.label}
              </Badge>
              <Badge variant="secondary" className="gap-1 font-normal">
                {document.visibility === "client_shared" ? (
                  <>
                    <GlobeIcon className="size-3" /> Client shared
                  </>
                ) : (
                  <>
                    <LockIcon className="size-3" /> Internal
                  </>
                )}
              </Badge>
              {document.projectId && document.projectKey ? (
                <Link
                  href={routes.workspaceProject(workspaceSlug, document.projectId)}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  <span className="font-mono">{document.projectKey}</span> · {document.projectName}
                </Link>
              ) : (
                <span className="text-xs text-muted-foreground">Workspace document</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canRequestApproval && document.projectId ? (
              <Button asChild size="sm" variant="outline">
                <Link
                  href={`${routes.workspaceApprovals(workspaceSlug)}?new=1&project=${document.projectId}&doc=${document.id}`}
                >
                  <BadgeCheckIcon />
                  Request approval
                </Link>
              </Button>
            ) : null}
            {document.canDelete ? (
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete document"
              >
                <Trash2Icon className="text-muted-foreground hover:text-destructive" />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <Tabs defaultValue="content" className="space-y-5">
        <TabsList>
          <TabsTrigger value="content">Document</TabsTrigger>
          <TabsTrigger value="history">
            <HistoryIcon className="mr-1.5 size-3.5" />
            Version history
            <span className="ml-1.5 text-xs text-muted-foreground tabular">
              {document.versions.length}
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="content">
          {document.canEdit ? (
            <form onSubmit={handleSave} className="space-y-4 rounded-xl border bg-card p-6">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
                >
                  <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="edit-doc-title">Title</Label>
                  <Input
                    id="edit-doc-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    disabled={saving}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-doc-status">Status</Label>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as DocumentStatus)}
                    disabled={saving}
                  >
                    <SelectTrigger id="edit-doc-status" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DOCUMENT_STATUS_VALUES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {DOCUMENT_STATUS_META[s].label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-doc-vis">Visibility</Label>
                  <Select
                    value={visibility}
                    onValueChange={(v) => setVisibility(v as DocumentVisibility)}
                    disabled={saving}
                  >
                    <SelectTrigger id="edit-doc-vis" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="internal">Internal only</SelectItem>
                      <SelectItem value="client_shared">Client shared</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-doc-cat">Category</Label>
                  <Select value={category} onValueChange={setCategory} disabled={saving}>
                    <SelectTrigger id="edit-doc-cat" className="w-full">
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
                  <Label htmlFor="edit-doc-summary">Revision note (optional)</Label>
                  <Input
                    id="edit-doc-summary"
                    placeholder="What changed in this revision?"
                    value={changeSummary}
                    onChange={(e) => setChangeSummary(e.target.value)}
                    disabled={saving}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-doc-body">Content</Label>
                <Textarea
                  id="edit-doc-body"
                  rows={14}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  disabled={saving}
                  className="font-mono text-xs leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-between border-t pt-4">
                <p className="text-xs text-muted-foreground">
                  Editing title or content creates a new immutable revision (v
                  {document.currentVersionNumber + 1}).
                </p>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
                  Save revision
                </Button>
              </div>
            </form>
          ) : (
            <article className="rounded-xl border bg-card p-6">
              <pre className="font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {document.content || "No content yet."}
              </pre>
            </article>
          )}
        </TabsContent>

        <TabsContent value="history">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="overflow-hidden rounded-xl border bg-card">
              <div className="border-b px-4 py-3 text-xs font-semibold text-muted-foreground uppercase">
                Revisions
              </div>
              <ul className="divide-y">
                {document.versions.map((ver) => {
                  const isCurrent = ver.versionNumber === document.currentVersionNumber;
                  const isSelected = selectedVersion?.id === ver.id;
                  return (
                    <li key={ver.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedVersion(ver)}
                        className={cn(
                          "w-full px-4 py-3 text-left transition-colors hover:bg-muted/40",
                          isSelected && "bg-brand/8",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold">
                            v{ver.versionNumber}
                          </span>
                          {isCurrent ? (
                            <Badge variant="secondary" className="text-[10px]">
                              Latest
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 truncate text-xs text-foreground">
                          {ver.changeSummary || ver.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular">
                          {ver.createdByName ?? "Unknown"} · {formatDateTime(ver.createdAt)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="rounded-xl border bg-card p-6 lg:col-span-2">
              {selectedVersion ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          v{selectedVersion.versionNumber}
                        </Badge>
                        <h3 className="text-sm font-semibold">{selectedVersion.title}</h3>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {selectedVersion.changeSummary ?? "Snapshot"} ·{" "}
                        {formatDateTime(selectedVersion.createdAt)}
                      </p>
                    </div>

                    {document.canEdit &&
                    selectedVersion.versionNumber !== document.currentVersionNumber ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={restoringId === selectedVersion.id}
                        onClick={() => handleRestore(selectedVersion)}
                      >
                        {restoringId === selectedVersion.id ? (
                          <Loader2Icon className="animate-spin" />
                        ) : (
                          <RotateCcwIcon />
                        )}
                        Restore as v{document.currentVersionNumber + 1}
                      </Button>
                    ) : null}
                  </div>

                  <pre className="max-h-[480px] overflow-y-auto rounded-lg border bg-subtle p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                    {selectedVersion.content || "(empty document)"}
                  </pre>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Select a revision to inspect.</p>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{document.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the document and all {document.versions.length} recorded
              revisions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleDelete}>
              Delete document
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
