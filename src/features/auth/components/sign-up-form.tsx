"use client";

import { AlertCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { TextStateButton } from "@/components/motion/micro-interactions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { routes } from "@/config/site";
import { signUp } from "@/lib/auth-client";
import { isInternalPath } from "@/lib/safe-links";
import { useSubmission } from "@/lib/use-submission";
import { signUpSchema } from "@/lib/validations/auth";

export function SignUpForm({
  nextPath,
  prefillEmail,
}: {
  nextPath?: string;
  prefillEmail?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState(
    typeof prefillEmail === "string" && prefillEmail.length <= 254 ? prefillEmail.trim() : "",
  );
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [errorPulse, setErrorPulse] = useState(0);
  const { pending, begin, finish } = useSubmission(setFormError);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = signUpSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        name: flat.name?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      setErrorPulse((n) => n + 1);
      return;
    }

    if (!begin()) return;
    try {
      const { data, error } = await signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        fetchOptions: { signal: AbortSignal.timeout(30_000) },
      });

      if (error || typeof data?.user?.id !== "string" || !data.user.id) {
        setFormError(
          error?.status === 429
            ? "Too many attempts. Wait a moment and try again."
            : error && error.status >= 400 && error.status < 500
              ? "Could not create your account. Please try again."
              : "We couldn't confirm your registration. Check your connection and try again.",
        );
        setErrorPulse((n) => n + 1);
        finish();
        return;
      }

      toast.success("Account created");
      router.push(isInternalPath(nextPath) ? nextPath : routes.onboarding);
      router.refresh();
    } catch {
      setFormError("Unable to reach the authentication service. Please try again.");
      setErrorPulse((n) => n + 1);
      finish();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? (
        <div
          key={`err-${errorPulse}`}
          role="alert"
          className="meridian-error-shake flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="signup-name">Full name</Label>
        <Input
          id="signup-name"
          maxLength={80}
          name="name"
          autoComplete="name"
          placeholder="Elena Vance"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.name)}
        />
        {fieldErrors.name ? <p className="text-xs text-destructive">{fieldErrors.name}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-email">Work email</Label>
        <Input
          id="signup-email"
          maxLength={254}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="elena@meridian.studio"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email ? <p className="text-xs text-destructive">{fieldErrors.email}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-password">Password</Label>
        <Input
          id="signup-password"
          name="password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 10 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.password)}
        />
        {fieldErrors.password ? (
          <p className="text-xs text-destructive">{fieldErrors.password}</p>
        ) : (
          <p className="text-xs text-muted-foreground">Minimum 10 characters.</p>
        )}
      </div>

      <TextStateButton
        type="submit"
        className="w-full"
        state={pending ? "pending" : "idle"}
        idleLabel="Create account"
        pendingLabel="Creating account..."
      />
    </form>
  );
}
