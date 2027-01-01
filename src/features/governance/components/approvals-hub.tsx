"use client";

import {
  AlertCircleIcon,
  BadgeCheckIcon,
  CheckCircle2Icon,
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  Loader2Icon,
  MessageSquareWarningIcon,
  MinusCircleIcon,
  PlusIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { type FormEvent, useMemo, useState } from "react";
import { toast } from "sonner";

import { TextStateButton } from "@/components/motion/micro-interactions";
import { triggerPeakEndConfetti } from "@/components/motion/operational-craft";
import { ChangeSummaryStrip, FilterChipBar } from "@/components/ui/affect-patterns";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { routes } from "@/config/site";
import { type ApprovalEntityType } from "@/db/schema/governance";
import {
  cancelApprovalAction,
  createApprovalAction,
  decideApprovalAction,
} from "@/features/governance/actions";
import { formatDateTime, formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  APPROVAL_ENTITY_META,
  APPROVAL_ENTITY_TYPE_VALUES,
  APPROVAL_STATUS_META,
  createApprovalSchema,
} from "@/lib/validations/governance";
import { type ApprovalListItem } from "@/server/services/approval.service";

import { type GovernanceProjectOption } from "./documents-library";

export type ApprovalDocOption = { id: string; projectId: string | null; title: string };
export type ApprovalUserOption = { userId: string; name: string; role: string };

type ApprovalsHubProps = {
  organizationId: string;
  workspaceSlug: string;
  currentUserId: string;
  canRequest: boolean;
  canDecideGlobally: boolean;
  approvals: ApprovalListItem[];
  projects: GovernanceProjectOption[];
  documents: ApprovalDocOption[];
  approvers: ApprovalUserOption[];
  initialNewOpen?: boolean;
  initialProjectId?: string;
  initialDocumentId?: string;
};

const APPROVAL_TABS = ["pending", "mine", "resolved", "all"] as const;

export function ApprovalsHub({
  organizationId,
  workspaceSlug,
  currentUserId,
  canRequest,
  canDecideGlobally,
  approvals,
  projects,
  documents,
  approvers,
  initialNewOpen = false,
  initialProjectId,
  initialDocumentId,
}: ApprovalsHubProps) {
  const router = useRouter();
  const [tab, setTab] = useQueryState(
    "view",
    parseAsStringLiteral(APPROVAL_TABS).withDefault("pending"),
  );

  const [createOpen, setCreateOpen] = useState(initialNewOpen && canRequest);
  const [projectId, setProjectId] = useState(initialProjectId ?? projects[0]?.id ?? "");
  const [documentId, setDocumentId] = useState(initialDocumentId ?? "__none__");
  const [entityType, setEntityType] = useState<ApprovalEntityType>(
    initialDocumentId ? "document" : "deliverable",
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [approverId, setApproverId] = useState(approvers[0]?.userId ?? "");
  const [dueDate, setDueDate] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createPending, setCreatePending] = useState(false);

  const [reviewing, setReviewing] = useState<ApprovalListItem | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [reviewPending, setReviewPending] = useState(false);

  const filtered = useMemo(() => {
    return approvals.filter((a) => {
      if (tab === "mine") return a.status === "pending" && a.approver?.id === currentUserId;
      if (tab === "pending") return a.status === "pending";
      if (tab === "resolved") return a.status !== "pending";
      return true;
    });
  }, [approvals, currentUserId, tab]);

  const projectDocs = useMemo(
    () => documents.filter((d) => d.projectId === projectId || d.projectId === null),
    [documents, projectId],
  );

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateError(null);

    const parsed = createApprovalSchema.safeParse({
      organizationId,
      projectId,
      documentId: documentId === "__none__" ? null : documentId,
      entityType,
      title,
      description,
      approverId,
      dueDate: dueDate || null,
    });
    if (!parsed.success) {
      setCreateError(parsed.error.issues[0]?.message ?? "Check approval details.");
      return;
    }

    setCreatePending(true);
    try {
      const res = await createApprovalAction(parsed.data, workspaceSlug);
      if (!res.ok) {
        setCreateError(res.error.message);
        setCreatePending(false);
        return;
      }
      toast.success("Approval request sent");
      setTitle("");
      setDescription("");
      setDueDate("");
      setCreateOpen(false);
      setCreatePending(false);
      router.refresh();
    } catch {
      setCreateError("Unable to create approval request.");
      setCreatePending(false);
    }
  }

  async function handleDecision(decision: "approved" | "changes_requested" | "rejected") {
    if (!reviewing) return;
    setReviewPending(true);
    try {
      const res = await decideApprovalAction(
        {
          organizationId,
          approvalId: reviewing.id,
          decision,
          decisionNote,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
      } else {
        if (decision === "approved") {
          triggerPeakEndConfetti();
        }
        toast.success(`Marked as ${APPROVAL_STATUS_META[decision].label}`);
        setReviewing(null);
        setDecisionNote("");
        router.refresh();
      }
    } finally {
      setReviewPending(false);
    }
  }

  async function handleCancel(approvalId: string) {
    const res = await cancelApprovalAction({ organizationId, approvalId }, workspaceSlug);
    if (!res.ok) toast.error(res.error.message);
    else {
      toast.success("Approval request canceled");
      router.refresh();
    }
  }

  const pendingCount = approvals.filter((a) => a.status === "pending").length;
  const awaitingMeCount = approvals.filter(
    (a) => a.status === "pending" && a.approver?.id === currentUserId,
  ).length;
  const resolvedCount = approvals.length - pendingCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Approvals</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Formal sign-offs for deliverables, SOW documents, milestones, and budget changes.
          </p>
        </div>

        {canRequest && projects.length > 0 ? (
          <Button
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon />
            Request approval
          </Button>
        ) : null}
      </div>

      {/* URL-persisted filter tabs */}
      <FilterChipBar
        ariaLabel="Filter approvals"
        value={tab}
        onChange={(next) => void setTab(next)}
        options={[
          { value: "pending", label: "Pending", count: pendingCount },
          { value: "mine", label: "Awaiting my review", count: awaitingMeCount },
          { value: "resolved", label: "Resolved", count: resolvedCount },
          { value: "all", label: "All", count: approvals.length },
        ]}
      />

      {/* Approval cards */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-14 text-center">
          <BadgeCheckIcon className="size-5 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No matching approvals</p>
          <p className="mt-1 max-w-sm text-xs text-muted-foreground">
            Request formal sign-off from internal leaders or client stakeholders to keep an audited
            record of every decision.
          </p>
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {filtered.map((item) => {
            const meta = APPROVAL_STATUS_META[item.status];
            const canDecideRow =
              item.status === "pending" &&
              (item.approver?.id === currentUserId || canDecideGlobally);
            const canCancelRow =
              item.status === "pending" &&
              (item.requestedBy?.id === currentUserId || canDecideGlobally);

            return (
              <div key={item.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1.5 font-normal",
                        item.status === "rejected" && "border-destructive/40 text-destructive",
                        item.status === "approved" && "border-success/40 text-foreground",
                      )}
                    >
                      {item.status === "approved" ? (
                        <CheckCircle2Icon className="size-3 text-success" aria-hidden="true" />
                      ) : item.status === "rejected" ? (
                        <XCircleIcon className="size-3 text-destructive" aria-hidden="true" />
                      ) : item.status === "changes_requested" ? (
                        <MessageSquareWarningIcon className="size-3 text-info" aria-hidden="true" />
                      ) : item.status === "canceled" ? (
                        <MinusCircleIcon
                          className="size-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                      ) : (
                        <ClockIcon className="size-3 text-warning" aria-hidden="true" />
                      )}
                      {meta.label}
                    </Badge>
                    <Badge variant="secondary" className="font-normal">
                      {APPROVAL_ENTITY_META[item.entityType].label}
                    </Badge>
                    <Link
                      href={routes.workspaceProject(workspaceSlug, item.projectId)}
                      className="font-mono text-xs text-muted-foreground hover:text-foreground hover:underline"
                    >
                      {item.projectKey} · {item.projectName}
                    </Link>
                  </div>

                  <h2 className="text-sm font-semibold">{item.title}</h2>
                  {item.description ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>Requested by {item.requestedBy?.name ?? "Unknown"}</span>
                    <span>·</span>
                    <span>Approver: {item.approver?.name ?? "Unassigned"}</span>
                    {item.dueDate ? (
                      <>
                        <span>·</span>
                        <span className="tabular">Due {formatIsoDate(item.dueDate)}</span>
                      </>
                    ) : null}
                    {item.documentId && item.documentTitle ? (
                      <>
                        <span>·</span>
                        <Link
                          href={routes.workspaceDocument(workspaceSlug, item.documentId)}
                          className="inline-flex items-center gap-1 text-foreground hover:underline"
                        >
                          <FileTextIcon className="size-3" />
                          {item.documentTitle}
                        </Link>
                      </>
                    ) : null}
                  </div>

                  {item.decidedAt ? (
                    <ChangeSummaryStrip
                      className="mt-2"
                      actor={item.decidedBy?.name ?? "Reviewer"}
                      label={`marked ${meta.label.toLowerCase()} ·`}
                      timestamp={formatDateTime(item.decidedAt)}
                      quote={item.decisionNote}
                      tone={
                        item.status === "approved"
                          ? "success"
                          : item.status === "rejected"
                            ? "destructive"
                            : item.status === "changes_requested"
                              ? "warning"
                              : "neutral"
                      }
                    />
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {canDecideRow ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setDecisionNote("");
                        setReviewing(item);
                      }}
                    >
                      Review &amp; decide
                    </Button>
                  ) : null}
                  {canCancelRow ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => handleCancel(item.id)}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Request Approval Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Request approval</DialogTitle>
            <DialogDescription>
              Send a formal review request. The designated approver will receive an in-app
              notification.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            {createError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{createError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="apr-title">Title</Label>
              <Input
                id="apr-title"
                placeholder="Sign-off on Phase 1 Architecture Specification"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={createPending}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="apr-project">Project</Label>
                <Select
                  value={projectId}
                  onValueChange={(v) => {
                    setProjectId(v);
                    setDocumentId("__none__");
                  }}
                  disabled={createPending}
                >
                  <SelectTrigger id="apr-project" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.key} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="apr-type">Approval type</Label>
                <Select
                  value={entityType}
                  onValueChange={(v) => setEntityType(v as ApprovalEntityType)}
                  disabled={createPending}
                >
                  <SelectTrigger id="apr-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APPROVAL_ENTITY_TYPE_VALUES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {APPROVAL_ENTITY_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="apr-approver">Approver</Label>
                <Select value={approverId} onValueChange={setApproverId} disabled={createPending}>
                  <SelectTrigger id="apr-approver" className="w-full">
                    <SelectValue placeholder="Select approver" />
                  </SelectTrigger>
                  <SelectContent>
                    {approvers.map((a) => (
                      <SelectItem key={a.userId} value={a.userId}>
                        {a.name} ({a.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="apr-due">Due date (optional)</Label>
                <Input
                  id="apr-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  disabled={createPending}
                />
              </div>
            </div>

            {projectDocs.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="apr-doc">Linked document (optional)</Label>
                <Select value={documentId} onValueChange={setDocumentId} disabled={createPending}>
                  <SelectTrigger id="apr-doc" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {projectDocs.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="apr-desc">Context / review instructions</Label>
              <Textarea
                id="apr-desc"
                rows={3}
                placeholder="Summarize what needs review or sign-off..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={createPending}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCreateOpen(false)}
                disabled={createPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createPending}>
                {createPending ? <Loader2Icon className="animate-spin" /> : <BadgeCheckIcon />}
                Send request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review & Decide Dialog */}
      <Dialog open={Boolean(reviewing)} onOpenChange={(open) => !open && setReviewing(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>Review approval request</DialogTitle>
            <DialogDescription>{reviewing?.title}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {reviewing?.description ? (
              <p className="rounded-lg border bg-subtle p-3 text-xs leading-relaxed text-muted-foreground">
                {reviewing.description}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="decision-note">Decision note (optional)</Label>
              <Textarea
                id="decision-note"
                rows={3}
                placeholder="Add sign-off comments or requested revisions..."
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                disabled={reviewPending}
              />
            </div>
          </div>

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reviewPending}
                onClick={() => handleDecision("changes_requested")}
              >
                <MessageSquareWarningIcon />
                Request changes
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                disabled={reviewPending}
                onClick={() => handleDecision("rejected")}
              >
                <XIcon />
                Reject
              </Button>
            </div>
            <TextStateButton
              type="button"
              size="sm"
              state={reviewPending ? "pending" : "idle"}
              idleLabel="Approve"
              pendingLabel="Recording..."
              idleIcon={<CheckIcon className="size-3.5" />}
              onClick={() => handleDecision("approved")}
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
