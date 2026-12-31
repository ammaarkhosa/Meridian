"use client";

import { AlertCircleIcon, KeyRoundIcon, Loader2Icon, SaveIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { routes } from "@/config/site";
import { updateProfileAction } from "@/features/profile/actions";
import { authClient } from "@/lib/auth-client";
import { useSubmission } from "@/lib/use-submission";
import { passwordSchema } from "@/lib/validations/auth";
import { TIMEZONE_OPTIONS, updateProfileSchema } from "@/lib/validations/workspace";
import { type UserProfileDetails } from "@/server/services/profile.service";

const deletionReceipt = z.object({ ok: z.literal(true) });
const deletionError = z.object({ error: z.string().trim().min(1).max(256) });

export function ProfileSettingsForm({ profile }: { profile: UserProfileDetails }) {
  const router = useRouter();
  const [name, setName] = useState(profile.name);
  const [jobTitle, setJobTitle] = useState(profile.jobTitle ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [timezone, setTimezone] = useState(profile.timezone);
  const [profileError, setProfileError] = useState<string | null>(null);
  const {
    pending: profilePending,
    begin: beginProfile,
    finish: finishProfile,
  } = useSubmission(setProfileError);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const {
    pending: passwordPending,
    begin: beginPassword,
    finish: finishPassword,
  } = useSubmission(setPasswordError);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const {
    pending: deletePending,
    begin: beginDelete,
    finish: finishDelete,
  } = useSubmission(setDeleteError);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError(null);

    const parsed = updateProfileSchema.safeParse({ name, jobTitle, bio, timezone });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? "Please check your profile details.");
      return;
    }

    if (!beginProfile()) return;
    try {
      const result = await updateProfileAction(parsed.data);
      if (!result.ok) {
        setProfileError(result.error.message);
      } else {
        toast.success("Profile saved");
        router.refresh();
      }
    } catch {
      setProfileError("Could not save your profile. Check your connection and try again.");
    } finally {
      finishProfile();
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError(null);

    if (currentPassword.length > 128) {
      setPasswordError("Current password must be at most 128 characters.");
      return;
    }
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    const parsedNew = passwordSchema.safeParse(newPassword);
    if (!parsedNew.success) {
      setPasswordError(parsedNew.error.issues[0]?.message ?? "New password is too weak.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    if (!beginPassword()) return;
    try {
      const { data, error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: false,
        fetchOptions: { signal: AbortSignal.timeout(30_000) },
      });

      if (error || typeof data?.user?.id !== "string" || !data.user.id) {
        setPasswordError(
          error?.status === 429
            ? "Too many attempts. Wait a moment and try again."
            : "Could not confirm the change. Check your current password and try again.",
        );
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated");
    } catch {
      setPasswordError("Could not reach the authentication service.");
    } finally {
      finishPassword();
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleteError(null);

    if (deleteConfirmText.trim() !== "DELETE") {
      setDeleteError('Type "DELETE" exactly to confirm permanent deletion.');
      return;
    }
    if (deletePassword.length > 128) {
      setDeleteError("Current password must be at most 128 characters.");
      return;
    }
    if (!deletePassword) {
      setDeleteError("Enter your current password to verify your identity.");
      return;
    }

    if (!beginDelete()) return;
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: deletePassword,
          confirmation: "DELETE",
        }),
      });
      const payload: unknown = await response.json();
      if (!response.ok || !deletionReceipt.safeParse(payload).success) {
        const failure = deletionError.safeParse(payload);
        setDeleteError(
          !response.ok && failure.success
            ? failure.data.error
            : "Could not confirm deletion. Check your account status before trying again.",
        );
        finishDelete();
        return;
      }
      setDeletePassword("");
      setDeleteConfirmText("");
      toast.success("Your account has been permanently deleted");
      setDeleteOpen(false);
      router.push(routes.home);
      router.refresh();
    } catch {
      setDeleteError(
        "Could not confirm deletion. Check your connection and account status before trying again.",
      );
      finishDelete();
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-6">
        <div className="mb-5">
          <h2 className="text-sm font-semibold">Personal details</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Visible to teammates across the workspaces you belong to.
          </p>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-4" noValidate>
          {profileError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">Full name</Label>
              <Input
                id="profile-name"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={profilePending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input id="profile-email" value={profile.email} disabled />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-title">Job title</Label>
              <Input
                id="profile-title"
                maxLength={80}
                placeholder="Managing Partner"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                disabled={profilePending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-timezone">Timezone</Label>
              <Select value={timezone} onValueChange={setTimezone} disabled={profilePending}>
                <SelectTrigger id="profile-timezone" className="w-full">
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

          <div className="space-y-1.5">
            <Label htmlFor="profile-bio">Short bio</Label>
            <Textarea
              id="profile-bio"
              maxLength={280}
              rows={3}
              placeholder="Delivery focus, practice area, or working hours..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              disabled={profilePending}
            />
          </div>

          <div className="flex justify-end border-t pt-4">
            <Button type="submit" disabled={profilePending}>
              {profilePending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
              {profilePending ? "Saving..." : "Save profile"}
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-xl border bg-card p-6">
        <div className="mb-5">
          <h2 className="text-sm font-semibold">Password &amp; security</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Update the password you use to sign in to Meridian.
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
          {passwordError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
            >
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              <span>{passwordError}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current password</Label>
              <Input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={passwordPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pw-new">New password</Label>
              <Input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                placeholder="Min 10 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={passwordPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pw-confirm">Confirm new password</Label>
              <Input
                id="pw-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={passwordPending}
              />
            </div>
          </div>

          <div className="flex justify-end border-t pt-4">
            <Button type="submit" variant="outline" disabled={passwordPending}>
              {passwordPending ? <Loader2Icon className="animate-spin" /> : <KeyRoundIcon />}
              {passwordPending ? "Updating..." : "Update password"}
            </Button>
          </div>
        </form>
      </div>

      {/* Danger zone — Google Play & GDPR compliant permanent account deletion */}
      <div className="rounded-xl border border-destructive/30 bg-card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-destructive">Delete account</h2>
            <p className="mt-1 max-w-lg text-xs leading-relaxed text-muted-foreground">
              Permanently remove your Meridian account, credentials, active sessions, profile, and
              any solo workspace from our database. Shared team workspaces must have another Owner
              assigned first.
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="shrink-0"
            onClick={() => {
              setDeleteError(null);
              setDeletePassword("");
              setDeleteConfirmText("");
              setDeleteOpen(true);
            }}
          >
            <Trash2Icon />
            Delete account
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t pt-3 text-xs text-muted-foreground">
          <Link href={routes.privacyPolicy} className="hover:text-foreground hover:underline">
            Privacy Policy
          </Link>
          <Link href={routes.terms} className="hover:text-foreground hover:underline">
            Terms of Service
          </Link>
        </div>
      </div>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) => {
          if (deletePending) return;
          setDeleteOpen(open);
          if (!open) {
            setDeletePassword("");
            setDeleteConfirmText("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. Your user record, sessions, profile, personal
              notifications, time entries, and any single-member workspace will be permanently
              erased from PostgreSQL.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <form onSubmit={handleDeleteAccount} className="space-y-3.5" noValidate>
            {deleteError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm-text">
                Type <span className="font-mono font-semibold">DELETE</span> to confirm
              </Label>
              <Input
                id="delete-confirm-text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
                disabled={deletePending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="delete-confirm-password">Current password</Label>
              <Input
                id="delete-confirm-password"
                type="password"
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                disabled={deletePending}
              />
            </div>

            <AlertDialogFooter className="pt-2">
              <AlertDialogCancel disabled={deletePending}>Cancel</AlertDialogCancel>
              <Button
                type="submit"
                variant="destructive"
                disabled={deletePending || deleteConfirmText.trim() !== "DELETE" || !deletePassword}
              >
                {deletePending ? <Loader2Icon className="animate-spin" /> : <Trash2Icon />}
                {deletePending ? "Deleting..." : "Permanently delete"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
