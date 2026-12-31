"use client";

import { AlertCircleIcon, Building2Icon, Loader2Icon } from "lucide-react";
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
import { createOrganizationAction } from "@/features/workspaces/actions";
import { useSubmission } from "@/lib/use-submission";
import {
  createOrganizationSchema,
  CURRENCY_OPTIONS,
  INDUSTRY_OPTIONS,
  slugifyWorkspaceName,
  TIMEZONE_OPTIONS,
} from "@/lib/validations/workspace";

type CreateWorkspaceFormProps = {
  submitLabel?: string;
  onSuccess?: (org: { id: string; slug: string; name: string }) => void;
};

export function CreateWorkspaceForm({
  submitLabel = "Create workspace",
  onSuccess,
}: CreateWorkspaceFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [industry, setIndustry] = useState<string>("");
  const [timezone, setTimezone] = useState<string>("UTC");
  const [currency, setCurrency] = useState<string>("USD");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { pending, begin, finish } = useSubmission(setFormError);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugifyWorkspaceName(value));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const payload = { name, slug, industry, timezone, currency };
    const parsed = createOrganizationSchema.safeParse(payload);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        slug: flat.slug?.[0],
        industry: flat.industry?.[0],
        timezone: flat.timezone?.[0],
        currency: flat.currency?.[0],
      });
      return;
    }

    if (!begin()) return;
    try {
      const result = await createOrganizationAction(parsed.data);
      if (!result.ok) {
        if (result.error.fieldErrors) {
          const mapped: Record<string, string | undefined> = {};
          for (const [k, v] of Object.entries(result.error.fieldErrors)) {
            mapped[k] = v?.[0];
          }
          setFieldErrors(mapped);
        }
        setFormError(result.error.message);
        finish();
        return;
      }

      toast.success(`Workspace "${result.data.name}" created`);
      if (onSuccess) {
        onSuccess(result.data);
      } else {
        router.push(routes.workspace(result.data.slug));
        router.refresh();
      }
    } catch {
      setFormError("Could not confirm creation. Check your workspaces before trying again.");
      finish();
    }
  }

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

      <div className="space-y-1.5">
        <Label htmlFor="workspace-name">Organization name</Label>
        <Input
          id="workspace-name"
          maxLength={80}
          name="name"
          placeholder="Northstar Advisory"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.name)}
        />
        {fieldErrors.name ? <p className="text-xs text-destructive">{fieldErrors.name}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="workspace-slug">Workspace URL</Label>
        <div className="flex items-center rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
          <span className="border-r border-input bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground select-none">
            /w/
          </span>
          <input
            id="workspace-slug"
            maxLength={48}
            aria-invalid={Boolean(fieldErrors.slug)}
            name="slug"
            placeholder="northstar-advisory"
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
            disabled={pending}
            className="h-9 w-full bg-transparent px-3 font-mono text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
          />
        </div>
        {fieldErrors.slug ? (
          <p className="text-xs text-destructive">{fieldErrors.slug}</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Lowercase letters, numbers, and hyphens. You can change this later.
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="workspace-industry">Practice / industry (optional)</Label>
        <Select value={industry} onValueChange={setIndustry} disabled={pending}>
          <SelectTrigger id="workspace-industry" className="w-full">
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="workspace-currency">Default currency</Label>
          <Select value={currency} onValueChange={setCurrency} disabled={pending}>
            <SelectTrigger id="workspace-currency" className="w-full">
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
          <Label htmlFor="workspace-timezone">Timezone</Label>
          <Select value={timezone} onValueChange={setTimezone} disabled={pending}>
            <SelectTrigger id="workspace-timezone" className="w-full">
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

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2Icon className="animate-spin" /> : <Building2Icon />}
        {pending ? "Creating workspace..." : submitLabel}
      </Button>
    </form>
  );
}
