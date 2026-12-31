"use client";

import { AlertCircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { TextStateButton } from "@/components/motion/micro-interactions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { routes } from "@/config/site";
import { signIn } from "@/lib/auth-client";
import { isInternalPath } from "@/lib/safe-links";
import { useSubmission } from "@/lib/use-submission";
import { signInSchema } from "@/lib/validations/auth";

export function SignInForm({
  nextPath,
  prefillEmail,
}: {
  nextPath?: string;
  prefillEmail?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState(
    typeof prefillEmail === "string" && prefillEmail.length <= 254 ? prefillEmail.trim() : "",
  );
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [errorPulse, setErrorPulse] = useState(0);
  const { pending, begin, finish } = useSubmission(setFormError);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flat.email?.[0],
        password: flat.password?.[0],
      });
      setErrorPulse((n) => n + 1);
      return;
    }

    if (!begin()) return;
    try {
      const { data, error } = await signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
        fetchOptions: { signal: AbortSignal.timeout(30_000) },
      });

      if (error || typeof data?.user?.id !== "string" || !data.user.id) {
        setFormError(
          error?.status === 429
            ? "Too many attempts. Wait a moment and try again."
            : error && error.status >= 400 && error.status < 500
              ? "Invalid email or password. Please try again."
              : "We couldn't confirm your sign-in. Check your connection and try again.",
        );
        setErrorPulse((n) => n + 1);
        finish();
        return;
      }

      toast.success("Signed in");
      router.push(isInternalPath(nextPath) ? nextPath : routes.home);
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
        <Label htmlFor="signin-email">Work email</Label>
        <Input
          id="signin-email"
          maxLength={254}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email ? <p className="text-xs text-destructive">{fieldErrors.email}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signin-password">Password</Label>
        <Input
          id="signin-password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="••••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.password)}
        />
        {fieldErrors.password ? (
          <p className="text-xs text-destructive">{fieldErrors.password}</p>
        ) : null}
      </div>

      <TextStateButton
        type="submit"
        className="w-full"
        state={pending ? "pending" : "idle"}
        idleLabel="Sign in"
        pendingLabel="Signing in..."
      />
    </form>
  );
}
