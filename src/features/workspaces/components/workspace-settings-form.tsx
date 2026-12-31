"use client";

import { AlertCircleIcon, Loader2Icon, LockIcon, SaveIcon } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { routes } from "@/config/site";
import { updateOrganizationAction } from "@/features/workspaces/actions";
import { useSubmission } from "@/lib/use-submission";
import {
  CURRENCY_OPTIONS,
  INDUSTRY_OPTIONS,
  TIMEZONE_OPTIONS,
  updateOrganizationSchema,
} from "@/lib/validations/workspace";

type WorkspaceSettingsFormProps = {
  organization: {
    id: string;
    name: string;
    slug: string;
    industry: string | null;
    timezone: string;
    currency: string;
  };
  canEdit: boolean;
};

export function WorkspaceSettingsForm({ organization, canEdit }: WorkspaceSettingsFormProps) {
  const router = useRouter();
  const [name, setName] = useState(organization.name);
  const [slug, setSlug] = useState(organization.slug);
  const [industry, setIndustry] = useState(organization.industry ?? "");
  const [timezone, setTimezone] = useState(organization.timezone);
  const [currency, setCurrency] = useState(organization.currency);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { pending, begin, finish } = useSubmission(setFormError);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;
    setFormError(null);
    setFieldErrors({});

    const payload = {
      organizationId: organization.id,
      name,
      slug,
      industry,
      timezone,
      currency,
    };

    const parsed = updateOrganizationSchema.safeParse(payload);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        slug: flat.slug?.[0],
        timezone: flat.timezone?.[0],
        currency: flat.currency?.[0],
      });
      return;
    }

    if (!begin()) return;
    try {
      const result = await updateOrganizationAction(parsed.data);
      if (!result.ok) {
        setFormError(result.error.message);
        finish();
        return;
      }

      toast.success("Workspace settings updated");
      finish();
      if (result.data.slugChanged) {
        router.replace(routes.workspaceSettings(result.data.slug));
      } else {
        router.refresh();
      }
    } catch {
      setFormError("Could not save workspace settings. Check your connection and try again.");
      finish();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {!canEdit ? (
        <div className="flex items-center gap-2.5 rounded-lg border bg-subtle px-3.5 py-2.5 text-xs text-muted-foreground">
          <LockIcon className="size-3.5 shrink-0" />
          <span>Only workspace Owners and Admins can modify organization settings.</span>
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="settings-org-name">Organization name</Label>
          <Input
            id="settings-org-name"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!canEdit || pending}
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name ? <p className="text-xs text-destructive">{fieldErrors.name}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-org-slug">Workspace URL</Label>
          <div className="flex items-center rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <span className="border-r border-input bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground select-none">
              /w/
            </span>
            <input
              id="settings-org-slug"
              maxLength={48}
              aria-invalid={Boolean(fieldErrors.slug)}
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              disabled={!canEdit || pending}
              className="h-9 w-full bg-transparent px-3 font-mono text-sm outline-none disabled:opacity-50"
            />
          </div>
          {fieldErrors.slug ? <p className="text-xs text-destructive">{fieldErrors.slug}</p> : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="settings-org-industry">Practice / industry</Label>
          <Select value={industry} onValueChange={setIndustry} disabled={!canEdit || pending}>
            <SelectTrigger id="settings-org-industry" className="w-full">
              <SelectValue placeholder="Select an industry" />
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
          <Label htmlFor="settings-org-currency">Default currency</Label>
          <Select value={currency} onValueChange={setCurrency} disabled={!canEdit || pending}>
            <SelectTrigger id="settings-org-currency" className="w-full">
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

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="settings-org-timezone">Default timezone</Label>
          <Select value={timezone} onValueChange={setTimezone} disabled={!canEdit || pending}>
            <SelectTrigger id="settings-org-timezone" className="w-full sm:max-w-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIMEZONE_OPTIONS.map((tz) => (
                <SelectItem key={tz} value={tz}>
                  {tz}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {canEdit ? (
        <div className="flex justify-end border-t pt-4">
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
            {pending ? "Saving..." : "Save changes"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
