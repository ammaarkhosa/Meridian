"use client";

import {
  AlertCircleIcon,
  CheckIcon,
  CopyIcon,
  Loader2Icon,
  MailIcon,
  MoreHorizontalIcon,
  SearchIcon,
  ShieldIcon,
  Trash2Icon,
  UserPlusIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/site";
import { type WorkspaceRole } from "@/db/schema/organizations";
import {
  inviteMemberAction,
  removeMemberAction,
  revokeInvitationAction,
  updateMemberRoleAction,
} from "@/features/team/actions";
import { formatShortDate, getInitials } from "@/lib/format";
import { inviteMemberSchema } from "@/lib/validations/workspace";
import {
  type WorkspaceInvitationItem,
  type WorkspaceMemberItem,
} from "@/server/services/member.service";

const ROLE_OPTIONS: Array<{ value: WorkspaceRole; label: string; description: string }> = [
  {
    value: "owner",
    label: "Owner",
    description: "Full administrative, billing, and ownership control over the workspace.",
  },
  {
    value: "admin",
    label: "Admin",
    description: "Manage workspace settings, members, projects, budgets, and audit logs.",
  },
  {
    value: "manager",
    label: "Manager",
    description: "Lead projects, assign work, approve time and budgets, and manage clients.",
  },
  {
    value: "member",
    label: "Member",
    description: "Collaborate on assigned projects, tasks, documents, and time tracking.",
  },
  {
    value: "client",
    label: "Client",
    description: "External stakeholder with scoped access to shared projects and approvals.",
  },
];

const ROLE_MATRIX_ROWS: Array<{ capability: string; roles: Record<WorkspaceRole, boolean> }> = [
  {
    capability: "Update workspace settings & billing defaults",
    roles: { owner: true, admin: true, manager: false, member: false, client: false },
  },
  {
    capability: "Invite & manage team roles",
    roles: { owner: true, admin: true, manager: false, member: false, client: false },
  },
  {
    capability: "Invite Members & Clients",
    roles: { owner: true, admin: true, manager: true, member: false, client: false },
  },
  {
    capability: "Create & manage projects, clients, approvals",
    roles: { owner: true, admin: true, manager: true, member: false, client: false },
  },
  {
    capability: "View workspace audit & activity log",
    roles: { owner: true, admin: true, manager: true, member: true, client: false },
  },
  {
    capability: "Work on assigned projects & tasks",
    roles: { owner: true, admin: true, manager: true, member: true, client: true },
  },
];

type TeamManagementProps = {
  organizationId: string;
  workspaceSlug: string;
  currentUserId: string;
  currentUserRole: WorkspaceRole;
  canInvite: boolean;
  canUpdateRoles: boolean;
  canRemoveMembers: boolean;
  assignableRoles: WorkspaceRole[];
  members: WorkspaceMemberItem[];
  invitations: WorkspaceInvitationItem[];
};

export function TeamManagement({
  organizationId,
  workspaceSlug,
  currentUserId,
  currentUserRole,
  canInvite,
  canUpdateRoles,
  canRemoveMembers,
  assignableRoles,
  members,
  invitations,
}: TeamManagementProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>(
    assignableRoles.includes("member") ? "member" : (assignableRoles[0] ?? "member"),
  );
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [invitePending, setInvitePending] = useState(false);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMemberItem | null>(null);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q),
    );
  }, [members, query]);

  function getInviteFullUrl(invitePath: string): string {
    if (typeof window !== "undefined") {
      return `${window.location.origin}${invitePath}`;
    }
    return invitePath;
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success("Invitation link copied");
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  async function handleInviteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setInviteError(null);

    const parsed = inviteMemberSchema.safeParse({
      organizationId,
      email: inviteEmail,
      role: inviteRole,
    });
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Enter a valid email and role.";
      setInviteError(firstIssue);
      return;
    }

    setInvitePending(true);
    try {
      const result = await inviteMemberAction(parsed.data, workspaceSlug);
      if (!result.ok) {
        setInviteError(result.error.message);
        setInvitePending(false);
        return;
      }

      const fullUrl = getInviteFullUrl(result.data.invitePath);
      setCreatedInviteUrl(fullUrl);
      setInvitePending(false);
      toast.success(`Invitation created for ${result.data.email}`);
      router.refresh();
    } catch {
      setInviteError("Could not create invitation.");
      setInvitePending(false);
    }
  }

  async function handleRoleChange(member: WorkspaceMemberItem, nextRole: WorkspaceRole) {
    if (member.role === nextRole) return;
    setBusyMemberId(member.id);
    try {
      const result = await updateMemberRoleAction(
        { organizationId, memberId: member.id, role: nextRole },
        workspaceSlug,
      );
      if (!result.ok) {
        toast.error(result.error.message);
      } else {
        toast.success(`Updated ${member.name}'s role to ${nextRole}`);
        router.refresh();
      }
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!memberToRemove) return;
    const target = memberToRemove;
    setBusyMemberId(target.id);
    setMemberToRemove(null);
    try {
      const result = await removeMemberAction(
        { organizationId, memberId: target.id },
        workspaceSlug,
      );
      if (!result.ok) {
        toast.error(result.error.message);
        return;
      }
      if (result.data.removedSelf) {
        toast.success("You left the workspace");
        router.push(routes.home);
      } else {
        toast.success(`Removed ${target.name} from the workspace`);
      }
      router.refresh();
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleRevokeInvitation(invitationId: string) {
    setBusyInviteId(invitationId);
    try {
      const result = await revokeInvitationAction({ organizationId, invitationId }, workspaceSlug);
      if (!result.ok) {
        toast.error(result.error.message);
      } else {
        toast.success("Invitation revoked");
        router.refresh();
      }
    } finally {
      setBusyInviteId(null);
    }
  }

  function canEditRowRole(member: WorkspaceMemberItem): boolean {
    if (!canUpdateRoles) return false;
    if (currentUserRole === "owner") return true;
    return member.role !== "owner";
  }

  function canRemoveRow(member: WorkspaceMemberItem): boolean {
    const isSelf = member.userId === currentUserId;
    if (isSelf) return true;
    if (!canRemoveMembers) return false;
    if (member.role === "owner" && currentUserRole !== "owner") return false;
    return true;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Team &amp; Roles</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage workspace membership, pending invitations, and role-based permissions.
          </p>
        </div>

        {canInvite ? (
          <Button
            onClick={() => {
              setInviteEmail("");
              setInviteError(null);
              setCreatedInviteUrl(null);
              setInviteOpen(true);
            }}
          >
            <UserPlusIcon />
            Invite member
          </Button>
        ) : null}
      </div>

      <Tabs defaultValue="members" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="members">
              Members
              <span className="ml-1.5 text-xs text-muted-foreground tabular">{members.length}</span>
            </TabsTrigger>
            {canInvite ? (
              <TabsTrigger value="invitations">
                Pending invitations
                <span className="ml-1.5 text-xs text-muted-foreground tabular">
                  {invitations.length}
                </span>
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="roles">Role permissions</TabsTrigger>
          </TabsList>

          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter members..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <TabsContent value="members">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Member</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="hidden sm:table-cell">Joined</TableHead>
                  <TableHead className="w-12 text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      No members match &ldquo;{query}&rdquo;.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredMembers.map((member) => {
                    const isSelf = member.userId === currentUserId;
                    const editable = canEditRowRole(member);
                    const removable = canRemoveRow(member);
                    const isBusy = busyMemberId === member.id;

                    return (
                      <TableRow key={member.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="size-8">
                              <AvatarFallback className="text-xs font-medium">
                                {getInitials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-medium">{member.name}</span>
                                {isSelf ? (
                                  <Badge variant="secondary" className="text-[10px]">
                                    You
                                  </Badge>
                                ) : null}
                              </div>
                              <p className="truncate text-xs text-muted-foreground">
                                {member.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {editable ? (
                            <Select
                              value={member.role}
                              onValueChange={(value) =>
                                handleRoleChange(member, value as WorkspaceRole)
                              }
                              disabled={isBusy}
                            >
                              <SelectTrigger className="h-8 w-32 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ROLE_OPTIONS.filter(
                                  (opt) => currentUserRole === "owner" || opt.value !== "owner",
                                ).map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <Badge variant="outline" className="capitalize">
                              {member.role}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-xs text-muted-foreground tabular sm:table-cell">
                          {formatShortDate(member.joinedAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {removable ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  disabled={isBusy}
                                  aria-label={`Actions for ${member.name}`}
                                >
                                  {isBusy ? (
                                    <Loader2Icon className="animate-spin" />
                                  ) : (
                                    <MoreHorizontalIcon />
                                  )}
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  variant="destructive"
                                  onSelect={() => setMemberToRemove(member)}
                                >
                                  <Trash2Icon />
                                  {isSelf ? "Leave workspace" : "Remove member"}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {canInvite ? (
          <TabsContent value="invitations">
            <div className="overflow-hidden rounded-xl border bg-card">
              {invitations.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
                  <MailIcon className="size-5 text-muted-foreground" />
                  <p className="mt-3 text-sm font-medium">No pending invitations</p>
                  <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                    Create an invitation to generate a secure join link for a teammate or client.
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setInviteEmail("");
                      setInviteError(null);
                      setCreatedInviteUrl(null);
                      setInviteOpen(true);
                    }}
                  >
                    <UserPlusIcon />
                    Invite member
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Invited email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="hidden sm:table-cell">Expires</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invitations.map((inv) => {
                      const inviteUrl = getInviteFullUrl(routes.invite(inv.token));
                      const isCopied = copiedKey === inv.id;
                      const isBusy = busyInviteId === inv.id;

                      return (
                        <TableRow key={inv.id}>
                          <TableCell>
                            <p className="text-sm font-medium">{inv.email}</p>
                            {inv.invitedByName ? (
                              <p className="text-xs text-muted-foreground">
                                Invited by {inv.invitedByName}
                              </p>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">
                              {inv.role}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden text-xs text-muted-foreground tabular sm:table-cell">
                            {formatShortDate(inv.expiresAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => copyText(inv.id, inviteUrl)}
                              >
                                {isCopied ? <CheckIcon /> : <CopyIcon />}
                                {isCopied ? "Copied" : "Copy link"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                className="text-destructive hover:text-destructive"
                                disabled={isBusy}
                                onClick={() => handleRevokeInvitation(inv.id)}
                              >
                                {isBusy ? <Loader2Icon className="animate-spin" /> : "Revoke"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </TabsContent>
        ) : null}

        <TabsContent value="roles">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Capability</TableHead>
                  {ROLE_OPTIONS.map((r) => (
                    <TableHead key={r.value} className="text-center">
                      {r.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {ROLE_MATRIX_ROWS.map((row) => (
                  <TableRow key={row.capability}>
                    <TableCell className="text-sm">{row.capability}</TableCell>
                    {ROLE_OPTIONS.map((r) => (
                      <TableCell key={r.value} className="text-center">
                        {row.roles[r.value] ? (
                          <CheckIcon className="mx-auto size-4 text-success" />
                        ) : (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      {/* Invite Member Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Invite to workspace</DialogTitle>
            <DialogDescription>
              Create a 7-day invitation link scoped to a specific email and role.
            </DialogDescription>
          </DialogHeader>

          {createdInviteUrl ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-success/30 bg-success/10 p-3.5 text-xs">
                <p className="font-medium text-foreground">Invitation link ready</p>
                <p className="mt-1 text-muted-foreground">
                  Share this link with{" "}
                  <span className="font-medium text-foreground">{inviteEmail}</span>. They must sign
                  in or register using this exact email to join.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input readOnly value={createdInviteUrl} className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copyText("new-invite", createdInviteUrl)}
                >
                  {copiedKey === "new-invite" ? <CheckIcon /> : <CopyIcon />}
                  Copy
                </Button>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCreatedInviteUrl(null);
                    setInviteEmail("");
                  }}
                >
                  Invite another
                </Button>
                <Button type="button" onClick={() => setInviteOpen(false)}>
                  Done
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleInviteSubmit} className="space-y-4" noValidate>
              {inviteError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
                >
                  <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                  <span>{inviteError}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email address</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="colleague@company.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  disabled={invitePending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role</Label>
                <Select
                  value={inviteRole}
                  onValueChange={(v) => setInviteRole(v as WorkspaceRole)}
                  disabled={invitePending}
                >
                  <SelectTrigger id="invite-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_OPTIONS.filter((opt) => assignableRoles.includes(opt.value)).map(
                      (opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <ShieldIcon className="mt-0.5 size-3 shrink-0" />
                  <span>{ROLE_OPTIONS.find((r) => r.value === inviteRole)?.description}</span>
                </p>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setInviteOpen(false)}
                  disabled={invitePending}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={invitePending}>
                  {invitePending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
                  {invitePending ? "Creating..." : "Create invitation"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Remove / Leave confirmation */}
      <AlertDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {memberToRemove?.userId === currentUserId
                ? "Leave this workspace?"
                : `Remove ${memberToRemove?.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {memberToRemove?.userId === currentUserId
                ? "You will lose access to this workspace and its projects until someone invites you again."
                : `${memberToRemove?.name} (${memberToRemove?.email}) will immediately lose access to this workspace.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={handleConfirmRemove}>
              {memberToRemove?.userId === currentUserId ? "Leave workspace" : "Remove member"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
