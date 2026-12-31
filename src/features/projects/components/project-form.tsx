"use client";

import { AlertCircleIcon, FolderKanbanIcon, Loader2Icon, SaveIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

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
import { Textarea } from "@/components/ui/textarea";
import {
  type ProjectBillingModel,
  type ProjectHealth,
  type ProjectPriority,
  type ProjectStatus,
} from "@/db/schema/projects";
import { createProjectAction, updateProjectAction } from "@/features/projects/actions";
import { useSubmission } from "@/lib/use-submission";
import {
  createProjectSchema,
  generateProjectKey,
  PROJECT_BILLING_META,
  PROJECT_BILLING_VALUES,
  PROJECT_HEALTH_META,
  PROJECT_HEALTH_VALUES,
  PROJECT_PRIORITY_META,
  PROJECT_PRIORITY_VALUES,
  PROJECT_STATUS_META,
  PROJECT_STATUS_VALUES,
  updateProjectSchema,
} from "@/lib/validations/project";
import { CURRENCY_OPTIONS } from "@/lib/validations/workspace";

export type ProjectFormClientOption = { id: string; name: string; code: string };
export type ProjectFormMemberOption = { userId: string; name: string; email: string };

type ProjectFormInitial = {
  id: string;
  name: string;
  key: string;
  description: string | null;
  clientId: string | null;
  leadId: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  priority: ProjectPriority;
  billingModel: ProjectBillingModel;
  budgetCents: number | null;
  hourlyRateCents: number | null;
  currency: string;
  startDate: string | null;
  targetDate: string | null;
};

type ProjectFormProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  currentUserId: string;
  clients: ProjectFormClientOption[];
  workspaceMembers: ProjectFormMemberOption[];
  defaultClientId?: string;
  initial?: ProjectFormInitial;
  disabled?: boolean;
  onSuccess?: (project: { id: string; key: string; name: string }) => void;
};

function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return String(cents / 100);
}

function parseMoneyInputToCents(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return Number.NaN;
  return Math.round(num * 100);
}

export function ProjectForm({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  currentUserId,
  clients,
  workspaceMembers,
  defaultClientId,
  initial,
  disabled = false,
  onSuccess,
}: ProjectFormProps) {
  const isEditing = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? "");
  const [key, setKey] = useState(initial?.key ?? "");
  const [keyTouched, setKeyTouched] = useState(isEditing);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [clientId, setClientId] = useState(initial?.clientId ?? defaultClientId ?? "__none__");
  const [leadId, setLeadId] = useState(initial?.leadId ?? currentUserId);
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? "planning");
  const [health, setHealth] = useState<ProjectHealth>(initial?.health ?? "on_track");
  const [priority, setPriority] = useState<ProjectPriority>(initial?.priority ?? "medium");
  const [billingModel, setBillingModel] = useState<ProjectBillingModel>(
    initial?.billingModel ?? "time_and_materials",
  );
  const [currency, setCurrency] = useState(initial?.currency ?? workspaceCurrency);
  const [budgetStr, setBudgetStr] = useState(centsToInput(initial?.budgetCents));
  const [rateStr, setRateStr] = useState(centsToInput(initial?.hourlyRateCents));
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { pending, begin, finish } = useSubmission(setFormError);

  function handleNameChange(value: string) {
    setName(value);
    if (!keyTouched) {
      setKey(generateProjectKey(value));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setFormError(null);
    setFieldErrors({});

    const budgetCents = parseMoneyInputToCents(budgetStr);
    const hourlyRateCents = parseMoneyInputToCents(rateStr);
    if (Number.isNaN(budgetCents)) {
      setFieldErrors({ budgetCents: "Enter a valid non-negative budget amount" });
      return;
    }
    if (Number.isNaN(hourlyRateCents)) {
      setFieldErrors({ hourlyRateCents: "Enter a valid non-negative hourly rate" });
      return;
    }

    const basePayload = {
      organizationId,
      clientId: clientId === "__none__" ? null : clientId,
      leadId: leadId === "__none__" ? null : leadId,
      name,
      key,
      description,
      status,
      health,
      priority,
      billingModel,
      budgetCents,
      hourlyRateCents,
      currency,
      startDate,
      targetDate,
    };

    const parsed = isEditing
      ? updateProjectSchema.safeParse({ ...basePayload, projectId: initial!.id })
      : createProjectSchema.safeParse(basePayload);

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      const mapped: Record<string, string | undefined> = {};
      for (const [k, v] of Object.entries(flat)) {
        mapped[k] = v?.[0];
      }
      setFieldErrors(mapped);
      setFormError(parsed.error.issues[0]?.message ?? "Please review the highlighted fields.");
      return;
    }

    if (!begin()) return;
    try {
      const result = isEditing
        ? await updateProjectAction(parsed.data, workspaceSlug)
        : await createProjectAction(parsed.data, workspaceSlug);

      if (!result.ok) {
        setFormError(result.error.message);
        finish();
        return;
      }

      toast.success(isEditing ? "Project updated" : `Project "${result.data.name}" created`);
      finish();
      onSuccess?.(result.data);
    } catch {
      setFormError("Could not confirm the save. Check the project list before trying again.");
      finish();
    }
  }

  const isLocked = disabled || pending;

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="project-name">Project name</Label>
          <Input
            id="project-name"
            maxLength={120}
            placeholder="Core Platform Modernization"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name ? <p className="text-xs text-destructive">{fieldErrors.name}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-key">Key</Label>
          <Input
            id="project-key"
            maxLength={10}
            placeholder="CPM"
            value={key}
            onChange={(e) => {
              setKeyTouched(true);
              setKey(e.target.value.toUpperCase());
            }}
            disabled={isLocked}
            className="font-mono uppercase"
            aria-invalid={Boolean(fieldErrors.key)}
          />
          {fieldErrors.key ? <p className="text-xs text-destructive">{fieldErrors.key}</p> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="project-client">Client</Label>
          <Select value={clientId} onValueChange={setClientId} disabled={isLocked}>
            <SelectTrigger id="project-client" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Internal (no client)</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-lead">Project lead</Label>
          <Select value={leadId} onValueChange={setLeadId} disabled={isLocked}>
            <SelectTrigger id="project-lead" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {isEditing ? <SelectItem value="__none__">Unassigned</SelectItem> : null}
              {workspaceMembers.map((m) => (
                <SelectItem key={m.userId} value={m.userId}>
                  {m.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="project-status">Status</Label>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as ProjectStatus)}
            disabled={isLocked}
          >
            <SelectTrigger id="project-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROJECT_STATUS_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {PROJECT_STATUS_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-health">Health</Label>
          <Select
            value={health}
            onValueChange={(v) => setHealth(v as ProjectHealth)}
            disabled={isLocked}
          >
            <SelectTrigger id="project-health" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROJECT_HEALTH_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {PROJECT_HEALTH_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-priority">Priority</Label>
          <Select
            value={priority}
            onValueChange={(v) => setPriority(v as ProjectPriority)}
            disabled={isLocked}
          >
            <SelectTrigger id="project-priority" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROJECT_PRIORITY_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {PROJECT_PRIORITY_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="project-billing">Billing model</Label>
          <Select
            value={billingModel}
            onValueChange={(v) => setBillingModel(v as ProjectBillingModel)}
            disabled={isLocked}
          >
            <SelectTrigger id="project-billing" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROJECT_BILLING_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {PROJECT_BILLING_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-currency">Currency</Label>
          <Select value={currency} onValueChange={setCurrency} disabled={isLocked}>
            <SelectTrigger id="project-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCY_OPTIONS.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-budget">Budget ({currency})</Label>
          <Input
            id="project-budget"
            type="number"
            min="0"
            step="0.01"
            placeholder="75000"
            value={budgetStr}
            onChange={(e) => setBudgetStr(e.target.value)}
            disabled={isLocked}
            className="tabular"
            aria-invalid={Boolean(fieldErrors.budgetCents)}
          />
          {fieldErrors.budgetCents ? (
            <p className="text-xs text-destructive">{fieldErrors.budgetCents}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-rate">Default hourly rate ({currency})</Label>
          <Input
            id="project-rate"
            type="number"
            min="0"
            step="0.01"
            placeholder="175"
            value={rateStr}
            onChange={(e) => setRateStr(e.target.value)}
            disabled={isLocked}
            className="tabular"
            aria-invalid={Boolean(fieldErrors.hourlyRateCents)}
          />
          {fieldErrors.hourlyRateCents ? (
            <p className="text-xs text-destructive">{fieldErrors.hourlyRateCents}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-start">Start date</Label>
          <Input
            id="project-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={isLocked}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="project-target">Target date</Label>
          <Input
            id="project-target"
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.targetDate)}
          />
          {fieldErrors.targetDate ? (
            <p className="text-xs text-destructive">{fieldErrors.targetDate}</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="project-description">Project brief</Label>
        <Textarea
          id="project-description"
          maxLength={4000}
          rows={3}
          placeholder="Scope, key deliverables, constraints, and success criteria..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={isLocked}
        />
      </div>

      {!disabled ? (
        <div className="flex justify-end border-t pt-4">
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Loader2Icon className="animate-spin" />
            ) : isEditing ? (
              <SaveIcon />
            ) : (
              <FolderKanbanIcon />
            )}
            {pending ? "Saving..." : isEditing ? "Save changes" : "Create project"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
