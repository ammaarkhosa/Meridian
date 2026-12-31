"use client";

import {
  ArrowRightIcon,
  CheckCircle2Icon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  Trash2Icon,
  XCircleIcon,
  ZapIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { type AutomationActionType, type AutomationTriggerType } from "@/db/schema/automations";
import {
  createAutomationRuleAction,
  deleteAutomationRuleAction,
  toggleAutomationRuleAction,
} from "@/features/operations/actions";
import { formatDateTime } from "@/lib/format";
import {
  AUTOMATION_ACTION_META,
  AUTOMATION_ACTION_VALUES,
  AUTOMATION_TRIGGER_META,
  AUTOMATION_TRIGGER_VALUES,
} from "@/lib/validations/operations";
import {
  type AutomationRuleListItem,
  type AutomationRunListItem,
} from "@/server/services/automation.service";

type AutomationsHubProps = {
  organizationId: string;
  workspaceSlug: string;
  canManage: boolean;
  rules: AutomationRuleListItem[];
  runs: AutomationRunListItem[];
  projects: Array<{ id: string; key: string; name: string }>;
  members: Array<{ userId: string; name: string; role: string }>;
};

type PresetTemplate = {
  label: string;
  caption: string;
  name: string;
  description: string;
  triggerType: AutomationTriggerType;
  triggerToStatus?: string;
  triggerPriority?: string;
  triggerDecision?: string;
  triggerMinAmount?: string;
  actionType: AutomationActionType;
  actionProjectHealth?: string;
  actionMessage?: string;
};

const PRESETS: PresetTemplate[] = [
  {
    label: "Review notification",
    caption: "Task -> In review · Notify project lead",
    name: "Notify lead when task enters review",
    description: "Alerts the project lead immediately whenever a deliverable moves to In Review.",
    triggerType: "task_status_changed",
    triggerToStatus: "in_review",
    actionType: "notify_user",
    actionMessage: "A task is ready for review.",
  },
  {
    label: "Large expense alert",
    caption: "Expense >= 500 · Flag project At risk",
    name: "Flag project at risk on large expense",
    description: "Automatically sets project health to At Risk when a single expense hits 500+.",
    triggerType: "expense_logged",
    triggerMinAmount: "500",
    actionType: "update_project_health",
    actionProjectHealth: "at_risk",
  },
  {
    label: "Auto-open approval",
    caption: "Task -> In review · Create approval",
    name: "Open formal approval on task review",
    description: "Creates a tracked approval request whenever a task transitions to In Review.",
    triggerType: "task_status_changed",
    triggerToStatus: "in_review",
    actionType: "create_approval",
    actionMessage: "Deliverable sign-off required",
  },
  {
    label: "Changes requested alert",
    caption: "Approval -> Changes requested · Notify lead",
    name: "Escalate approval changes requested",
    description: "Notifies the project lead when a stakeholder requests changes on an approval.",
    triggerType: "approval_decided",
    triggerDecision: "changes_requested",
    actionType: "notify_user",
    actionMessage: "Stakeholder requested changes on an approval.",
  },
];

function formatTriggerSummary(rule: AutomationRuleListItem): string {
  const cfg = rule.triggerConfig ?? {};
  switch (rule.triggerType) {
    case "task_status_changed":
      return cfg.toStatus
        ? `Task status -> ${String(cfg.toStatus).replace("_", " ")}`
        : "Any task status change";
    case "task_created":
      return cfg.priority ? `Task created (${String(cfg.priority)} priority)` : "Any task created";
    case "approval_decided":
      return cfg.decision
        ? `Approval -> ${String(cfg.decision).replace("_", " ")}`
        : "Any approval decision";
    case "expense_logged":
      return typeof cfg.minAmountCents === "number" && cfg.minAmountCents > 0
        ? `Expense >= ${(cfg.minAmountCents / 100).toFixed(2)}`
        : "Any expense logged";
  }
}

function formatActionSummary(rule: AutomationRuleListItem, memberMap: Map<string, string>): string {
  const cfg = rule.actionConfig ?? {};
  const targetName =
    typeof cfg.targetUserId === "string"
      ? (memberMap.get(cfg.targetUserId) ?? "Selected member")
      : "Project lead";

  switch (rule.actionType) {
    case "notify_user":
      return `Notify ${targetName}`;
    case "assign_task":
      return `Assign task to ${targetName}`;
    case "create_approval":
      return `Open approval for ${targetName}`;
    case "update_project_health":
      return `Set project health -> ${String(cfg.health ?? "at_risk").replace("_", " ")}`;
  }
}

export function AutomationsHub({
  organizationId,
  workspaceSlug,
  canManage,
  rules,
  runs,
  projects,
  members,
}: AutomationsHubProps) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AutomationRuleListItem | null>(null);
  const [isPending, startTransition] = useTransition();

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState<string>("__all__");
  const [triggerType, setTriggerType] = useState<AutomationTriggerType>("task_status_changed");
  const [triggerToStatus, setTriggerToStatus] = useState<string>("in_review");
  const [triggerPriority, setTriggerPriority] = useState<string>("urgent");
  const [triggerDecision, setTriggerDecision] = useState<string>("changes_requested");
  const [triggerMinAmount, setTriggerMinAmount] = useState<string>("500");
  const [actionType, setActionType] = useState<AutomationActionType>("notify_user");
  const [actionTargetUserId, setActionTargetUserId] = useState<string>("__lead__");
  const [actionProjectHealth, setActionProjectHealth] = useState<string>("at_risk");
  const [actionMessage, setActionMessage] = useState<string>("");

  const memberMap = new Map(members.map((m) => [m.userId, m.name]));
  const activeCount = rules.filter((r) => r.enabled).length;
  const totalRuns = rules.reduce((sum, r) => sum + r.runCount, 0);

  function openBlankDialog() {
    setName("");
    setDescription("");
    setProjectId("__all__");
    setTriggerType("task_status_changed");
    setTriggerToStatus("in_review");
    setTriggerPriority("urgent");
    setTriggerDecision("changes_requested");
    setTriggerMinAmount("500");
    setActionType("notify_user");
    setActionTargetUserId("__lead__");
    setActionProjectHealth("at_risk");
    setActionMessage("");
    setDialogOpen(true);
  }

  function applyPreset(preset: PresetTemplate) {
    setName(preset.name);
    setDescription(preset.description);
    setProjectId("__all__");
    setTriggerType(preset.triggerType);
    if (preset.triggerToStatus) setTriggerToStatus(preset.triggerToStatus);
    if (preset.triggerPriority) setTriggerPriority(preset.triggerPriority);
    if (preset.triggerDecision) setTriggerDecision(preset.triggerDecision);
    if (preset.triggerMinAmount) setTriggerMinAmount(preset.triggerMinAmount);
    setActionType(preset.actionType);
    setActionTargetUserId("__lead__");
    if (preset.actionProjectHealth) setActionProjectHealth(preset.actionProjectHealth);
    setActionMessage(preset.actionMessage ?? "");
    setDialogOpen(true);
  }

  function handleCreateRule(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAutomationRuleAction(
        {
          organizationId,
          projectId: projectId === "__all__" ? null : projectId,
          name,
          description: description || null,
          enabled: true,
          triggerType,
          triggerToStatus: triggerType === "task_status_changed" ? triggerToStatus : null,
          triggerPriority: triggerType === "task_created" ? triggerPriority : null,
          triggerDecision: triggerType === "approval_decided" ? triggerDecision : null,
          triggerMinAmount: triggerType === "expense_logged" ? triggerMinAmount : null,
          actionType,
          actionTargetUserId:
            actionType === "update_project_health" || actionTargetUserId === "__lead__"
              ? null
              : actionTargetUserId,
          actionProjectHealth: actionType === "update_project_health" ? actionProjectHealth : null,
          actionMessage: actionMessage || null,
        },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Automation "${res.data.name}" created`);
      setDialogOpen(false);
      router.refresh();
    });
  }

  function handleToggleRule(rule: AutomationRuleListItem) {
    startTransition(async () => {
      const res = await toggleAutomationRuleAction(
        { organizationId, ruleId: rule.id, enabled: !rule.enabled },
        workspaceSlug,
      );
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(res.data.enabled ? "Automation enabled" : "Automation paused");
      router.refresh();
    });
  }

  function handleConfirmDelete() {
    if (!deleteTarget) return;
    const rule = deleteTarget;
    startTransition(async () => {
      const res = await deleteAutomationRuleAction(organizationId, rule.id, workspaceSlug);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Deleted "${rule.name}"`);
      setDeleteTarget(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workflow Automation</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Event-driven operational rules that trigger automatically on task, approval, and expense
            updates.
          </p>
        </div>

        {canManage ? (
          <Button size="sm" onClick={openBlankDialog}>
            <PlusIcon />
            New rule
          </Button>
        ) : null}
      </div>

      {/* Summary KPIs */}
      <div className="meridian-metrics grid grid-cols-1 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Active rules</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">{activeCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">{rules.length} configured total</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Total executions</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">{totalRuns}</p>
          <p className="mt-1 text-xs text-muted-foreground">Completed rule runs</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-xs text-muted-foreground">Recent log entries</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular">{runs.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">Latest 40 execution records</p>
        </div>
      </div>

      {/* Quick-start presets */}
      {canManage ? (
        <section className="space-y-2.5">
          <p className="text-xs font-medium text-muted-foreground">Quick-start templates</p>
          <div className="meridian-metrics grid grid-cols-2 xl:grid-cols-4">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="group rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-brand/50 hover:bg-muted/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">{preset.label}</span>
                  <ZapIcon className="size-3.5 text-muted-foreground group-hover:text-brand" />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{preset.caption}</p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Configured Rules */}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ZapIcon className="size-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Automation Rules</h2>
          </div>
          <span className="text-xs text-muted-foreground">{rules.length} rule(s)</span>
        </div>

        {rules.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium">No workflow automations configured</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Pick a quick-start template above or create a custom trigger-action rule.
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{rule.name}</span>
                    <Badge variant={rule.enabled ? "default" : "secondary"} className="text-[10px]">
                      {rule.enabled ? "Active" : "Paused"}
                    </Badge>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {rule.projectKey ? `${rule.projectKey}` : "Workspace-wide"}
                    </Badge>
                  </div>
                  {rule.description ? (
                    <p className="text-xs text-muted-foreground">{rule.description}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
                      IF {formatTriggerSummary(rule)}
                    </span>
                    <ArrowRightIcon className="size-3 text-muted-foreground" />
                    <span className="rounded bg-brand/10 px-2 py-0.5 font-medium text-foreground">
                      THEN {formatActionSummary(rule, memberMap)}
                    </span>
                    <span className="ml-1 text-[11px] text-muted-foreground tabular">
                      · {rule.runCount} run{rule.runCount === 1 ? "" : "s"}
                      {rule.lastRunAt ? ` · Last ${formatDateTime(rule.lastRunAt)}` : ""}
                    </span>
                  </div>
                </div>

                {canManage ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleToggleRule(rule)}
                    >
                      {rule.enabled ? <PauseIcon /> : <PlayIcon />}
                      {rule.enabled ? "Pause" : "Enable"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={isPending}
                      onClick={() => setDeleteTarget(rule)}
                      aria-label={`Delete ${rule.name}`}
                    >
                      <Trash2Icon className="size-4 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Execution History */}
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-3.5">
          <h2 className="text-sm font-semibold">Recent Executions</h2>
          <span className="text-xs text-muted-foreground">Immutable run log</span>
        </div>

        {runs.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-muted-foreground">
            Executions appear here automatically when matching workspace events fire.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Rule</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="hidden md:table-cell">Status</TableHead>
                <TableHead className="text-right">Timestamp</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell className="text-sm font-medium">{run.ruleName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {run.summary}
                    {run.errorMessage ? (
                      <span className="block text-destructive">{run.errorMessage}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {run.status === "succeeded" ? (
                      <Badge variant="secondary" className="gap-1 text-[11px] text-success">
                        <CheckCircle2Icon className="size-3" />
                        Succeeded
                      </Badge>
                    ) : run.status === "failed" ? (
                      <Badge variant="destructive" className="gap-1 text-[11px]">
                        <XCircleIcon className="size-3" />
                        Failed
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[11px]">
                        Skipped
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular">
                    {formatDateTime(run.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {/* Create Rule Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle>Create workflow automation</DialogTitle>
            <DialogDescription>
              Define a live trigger condition and the automated operational action to run.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateRule} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rule-name">Rule name</Label>
              <Input
                id="rule-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Notify lead when task enters review"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Scope</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All workspace projects</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.key} · {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>When (Trigger)</Label>
                <Select
                  value={triggerType}
                  onValueChange={(v) => setTriggerType(v as AutomationTriggerType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUTOMATION_TRIGGER_VALUES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {AUTOMATION_TRIGGER_META[t].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Dynamic trigger condition */}
            {triggerType === "task_status_changed" ? (
              <div className="space-y-1.5">
                <Label>Target task status</Label>
                <Select value={triggerToStatus} onValueChange={setTriggerToStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_progress">In progress</SelectItem>
                    <SelectItem value="in_review">In review</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                    <SelectItem value="todo">To do</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {triggerType === "task_created" ? (
              <div className="space-y-1.5">
                <Label>Priority filter</Label>
                <Select value={triggerPriority} onValueChange={setTriggerPriority}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="urgent">Urgent</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {triggerType === "approval_decided" ? (
              <div className="space-y-1.5">
                <Label>Decision matches</Label>
                <Select value={triggerDecision} onValueChange={setTriggerDecision}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="changes_requested">Changes requested</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            {triggerType === "expense_logged" ? (
              <div className="space-y-1.5">
                <Label htmlFor="min-expense">Minimum expense amount</Label>
                <Input
                  id="min-expense"
                  type="number"
                  min="0"
                  step="0.01"
                  value={triggerMinAmount}
                  onChange={(e) => setTriggerMinAmount(e.target.value)}
                  placeholder="500.00"
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Then (Action)</Label>
                <Select
                  value={actionType}
                  onValueChange={(v) => setActionType(v as AutomationActionType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUTOMATION_ACTION_VALUES.map((a) => (
                      <SelectItem key={a} value={a}>
                        {AUTOMATION_ACTION_META[a].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {actionType === "update_project_health" ? (
                <div className="space-y-1.5">
                  <Label>Set project health to</Label>
                  <Select value={actionProjectHealth} onValueChange={setActionProjectHealth}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="on_track">On track</SelectItem>
                      <SelectItem value="at_risk">At risk</SelectItem>
                      <SelectItem value="off_track">Off track</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label>Target member</Label>
                  <Select value={actionTargetUserId} onValueChange={setActionTargetUserId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {actionType !== "assign_task" ? (
                        <SelectItem value="__lead__">Project lead (automatic)</SelectItem>
                      ) : null}
                      {members.map((m) => (
                        <SelectItem key={m.userId} value={m.userId}>
                          {m.name} ({m.role})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            {actionType === "notify_user" || actionType === "create_approval" ? (
              <div className="space-y-1.5">
                <Label htmlFor="action-msg">
                  {actionType === "create_approval"
                    ? "Approval title (optional)"
                    : "Notification message (optional)"}
                </Label>
                <Input
                  id="action-msg"
                  value={actionMessage}
                  onChange={(e) => setActionMessage(e.target.value)}
                  placeholder="Leave blank to use automatic event context"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="rule-desc">Description (optional)</Label>
              <Textarea
                id="rule-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain when and why this workflow runs..."
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? <Loader2Icon className="animate-spin" /> : null}
                Create rule
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete automation rule?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes &ldquo;{deleteTarget?.name}&rdquo; and its execution history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDelete}>Delete rule</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
