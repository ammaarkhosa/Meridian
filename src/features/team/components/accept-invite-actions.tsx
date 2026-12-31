"use client";

import { AlertCircleIcon, CheckIcon, Loader2Icon, LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/site";
import { acceptInvitationAction } from "@/features/team/actions";
import { signOut } from "@/lib/auth-client";

type AcceptInviteActionsProps = {
  token: string;
  invitedEmail: string;
  signedInEmail: string | null;
  organizationName: string;
};

export function AcceptInviteActions({
  token,
  invitedEmail,
  signedInEmail,
  organizationName,
}: AcceptInviteActionsProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const invitePath = routes.invite(token);
  const emailMatches =
    signedInEmail !== null &&
    signedInEmail.trim().toLowerCase() === invitedEmail.trim().toLowerCase();

  async function handleAccept() {
    setError(null);
    setPending(true);
    try {
      const result = await acceptInvitationAction(token);
      if (!result.ok) {
        setError(result.error.message);
        setPending(false);
        return;
      }
      toast.success(`Joined ${result.data.organizationName}`);
      router.push(routes.workspace(result.data.organizationSlug));
      router.refresh();
    } catch {
      setError("Could not accept this invitation. Please try again.");
      setPending(false);
    }
  }

  async function handleSwitchAccount() {
    setPending(true);
    await signOut();
    router.push(
      `${routes.signIn}?next=${encodeURIComponent(invitePath)}&email=${encodeURIComponent(invitedEmail)}`,
    );
    router.refresh();
  }

  if (!signedInEmail) {
    return (
      <div className="space-y-2.5">
        <Button
          className="w-full"
          onClick={() =>
            router.push(
              `${routes.signUp}?next=${encodeURIComponent(invitePath)}&email=${encodeURIComponent(invitedEmail)}`,
            )
          }
        >
          Create account to join {organizationName}
        </Button>
        <Button
          variant="outline"
          className="w-full"
          onClick={() =>
            router.push(
              `${routes.signIn}?next=${encodeURIComponent(invitePath)}&email=${encodeURIComponent(invitedEmail)}`,
            )
          }
        >
          Sign in with existing account
        </Button>
      </div>
    );
  }

  if (!emailMatches) {
    return (
      <div className="space-y-3">
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs text-foreground"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            You are signed in as <span className="font-medium">{signedInEmail}</span>, but this
            invitation is for <span className="font-medium">{invitedEmail}</span>.
          </span>
        </div>
        <Button
          variant="outline"
          className="w-full"
          disabled={pending}
          onClick={handleSwitchAccount}
        >
          {pending ? <Loader2Icon className="animate-spin" /> : <LogOutIcon />}
          Sign out and switch account
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <Button className="w-full" disabled={pending} onClick={handleAccept}>
        {pending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
        {pending ? "Joining workspace..." : `Accept & join ${organizationName}`}
      </Button>
    </div>
  );
}
