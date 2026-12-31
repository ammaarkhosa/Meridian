"use client";

import { AlertCircleIcon, Building2Icon, Loader2Icon, SaveIcon } from "lucide-react";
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
import { type ClientPipelineStage, type ClientStatus } from "@/db/schema/clients";
import { createClientAction, updateClientAction } from "@/features/clients/actions";
import {
  CLIENT_PIPELINE_STAGE_META,
  CLIENT_PIPELINE_STAGE_VALUES,
  CLIENT_STATUS_META,
  CLIENT_STATUS_VALUES,
  createClientSchema,
  generateClientCode,
  updateClientSchema,
} from "@/lib/validations/client";
import { useSubmission } from "@/lib/use-submission";
import { CURRENCY_OPTIONS, INDUSTRY_OPTIONS } from "@/lib/validations/workspace";

type ClientFormInitial = {
  id: string;
  name: string;
  code: string;
  industry: string | null;
  website: string | null;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  billingEmail: string | null;
  currency: string | null;
  status: ClientStatus;
  pipelineStage?: ClientPipelineStage;
  dealValueCents?: number | null;
  notes: string | null;
};

type ClientFormProps = {
  organizationId: string;
  workspaceSlug: string;
  workspaceCurrency: string;
  initial?: ClientFormInitial;
  disabled?: boolean;
  onSuccess?: (client: { id: string; name: string }) => void;
};

export function ClientForm({
  organizationId,
  workspaceSlug,
  workspaceCurrency,
  initial,
  disabled = false,
  onSuccess,
}: ClientFormProps) {
  const isEditing = Boolean(initial);
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [codeTouched, setCodeTouched] = useState(isEditing);
  const [industry, setIndustry] = useState(initial?.industry ?? "");
  const [website, setWebsite] = useState(initial?.website ?? "");
  const [primaryContactName, setPrimaryContactName] = useState(initial?.primaryContactName ?? "");
  const [primaryContactEmail, setPrimaryContactEmail] = useState(
    initial?.primaryContactEmail ?? "",
  );
  const [primaryContactPhone, setPrimaryContactPhone] = useState(
    initial?.primaryContactPhone ?? "",
  );
  const [billingEmail, setBillingEmail] = useState(initial?.billingEmail ?? "");
  const [currency, setCurrency] = useState(initial?.currency ?? "");
  const [status, setStatus] = useState<ClientStatus>(initial?.status ?? "active");
  const [pipelineStage, setPipelineStage] = useState<ClientPipelineStage>(
    initial?.pipelineStage ?? (initial?.status === "lead" ? "lead" : "won"),
  );
  const [dealValueStr, setDealValueStr] = useState(
    initial?.dealValueCents ? String(initial.dealValueCents / 100) : "",
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { pending, begin, finish } = useSubmission(setFormError);

  function handleNameChange(value: string) {
    setName(value);
    if (!codeTouched) {
      setCode(generateClientCode(value));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    setFormError(null);
    setFieldErrors({});

    const parsedDeal =
      dealValueStr.trim() === "" ? null : Math.round(Number(dealValueStr.trim()) * 100);
    if (parsedDeal !== null && (!Number.isFinite(parsedDeal) || parsedDeal < 0)) {
      setFormError("Enter a valid non-negative estimated deal value.");
      return;
    }

    const basePayload = {
      organizationId,
      name,
      code,
      industry,
      website,
      primaryContactName,
      primaryContactEmail,
      primaryContactPhone,
      billingEmail,
      currency: currency === "__default__" ? "" : currency,
      status,
      pipelineStage,
      dealValueCents: parsedDeal,
      notes,
    };

    const parsed = isEditing
      ? updateClientSchema.safeParse({ ...basePayload, clientId: initial!.id })
      : createClientSchema.safeParse(basePayload);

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
        ? await updateClientAction(parsed.data, workspaceSlug)
        : await createClientAction(parsed.data, workspaceSlug);

      if (!result.ok) {
        setFormError(result.error.message);
        finish();
        return;
      }

      toast.success(isEditing ? "Client updated" : `Client "${result.data.name}" added`);
      finish();
      onSuccess?.(result.data);
    } catch {
      setFormError("Could not confirm the save. Check the client list before trying again.");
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
          <Label htmlFor="client-name">Client name</Label>
          <Input
            id="client-name"
            maxLength={100}
            placeholder="Vanguard Financial Group"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name ? <p className="text-xs text-destructive">{fieldErrors.name}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-code">Client code</Label>
          <Input
            id="client-code"
            maxLength={10}
            placeholder="VGF"
            value={code}
            onChange={(e) => {
              setCodeTouched(true);
              setCode(e.target.value.toUpperCase());
            }}
            disabled={isLocked}
            className="font-mono uppercase"
            aria-invalid={Boolean(fieldErrors.code)}
          />
          {fieldErrors.code ? <p className="text-xs text-destructive">{fieldErrors.code}</p> : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="client-status">Status</Label>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as ClientStatus)}
            disabled={isLocked}
          >
            <SelectTrigger id="client-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CLIENT_STATUS_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {CLIENT_STATUS_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-industry">Industry</Label>
          <Select value={industry} onValueChange={setIndustry} disabled={isLocked}>
            <SelectTrigger id="client-industry" className="w-full">
              <SelectValue placeholder="Optional" />
            </SelectTrigger>
            <SelectContent>
              {INDUSTRY_OPTIONS.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-currency">Billing currency</Label>
          <Select
            value={currency || "__default__"}
            onValueChange={(v) => setCurrency(v === "__default__" ? "" : v)}
            disabled={isLocked}
          >
            <SelectTrigger id="client-currency" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__default__">Workspace default ({workspaceCurrency})</SelectItem>
              {CURRENCY_OPTIONS.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="client-stage">CRM Pipeline stage</Label>
          <Select
            value={pipelineStage}
            onValueChange={(v) => setPipelineStage(v as ClientPipelineStage)}
            disabled={isLocked}
          >
            <SelectTrigger id="client-stage" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CLIENT_PIPELINE_STAGE_VALUES.map((val) => (
                <SelectItem key={val} value={val}>
                  {CLIENT_PIPELINE_STAGE_META[val].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-deal-value">
            Estimated deal value ({currency || workspaceCurrency})
          </Label>
          <Input
            id="client-deal-value"
            type="number"
            min="0"
            step="100"
            placeholder="25000"
            value={dealValueStr}
            onChange={(e) => setDealValueStr(e.target.value)}
            disabled={isLocked}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="client-contact-name">Primary contact</Label>
          <Input
            id="client-contact-name"
            maxLength={80}
            placeholder="Marcus Hale"
            value={primaryContactName}
            onChange={(e) => setPrimaryContactName(e.target.value)}
            disabled={isLocked}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-contact-email">Contact email</Label>
          <Input
            id="client-contact-email"
            maxLength={254}
            type="email"
            placeholder="marcus@vanguard.example"
            value={primaryContactEmail}
            onChange={(e) => setPrimaryContactEmail(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.primaryContactEmail)}
          />
          {fieldErrors.primaryContactEmail ? (
            <p className="text-xs text-destructive">{fieldErrors.primaryContactEmail}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-billing-email">Billing email</Label>
          <Input
            id="client-billing-email"
            maxLength={254}
            type="email"
            placeholder="ap@vanguard.example"
            value={billingEmail}
            onChange={(e) => setBillingEmail(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.billingEmail)}
          />
          {fieldErrors.billingEmail ? (
            <p className="text-xs text-destructive">{fieldErrors.billingEmail}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="client-website">Website</Label>
          <Input
            id="client-website"
            maxLength={2048}
            placeholder="https://vanguard.example"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            disabled={isLocked}
            aria-invalid={Boolean(fieldErrors.website)}
          />
          {fieldErrors.website ? (
            <p className="text-xs text-destructive">{fieldErrors.website}</p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="client-phone">Phone (optional)</Label>
        <Input
          id="client-phone"
          maxLength={40}
          placeholder="+1 (212) 555-0148"
          value={primaryContactPhone}
          onChange={(e) => setPrimaryContactPhone(e.target.value)}
          disabled={isLocked}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="client-notes">Account notes</Label>
        <Textarea
          id="client-notes"
          maxLength={2000}
          rows={3}
          placeholder="Engagement terms, invoicing cadence, or stakeholder preferences..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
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
              <Building2Icon />
            )}
            {pending ? "Saving..." : isEditing ? "Save changes" : "Add client"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
