import { type WorkspaceRole } from "@/db/schema/organizations";

import { AppError } from "./errors";

export const WORKSPACE_ROLES: readonly WorkspaceRole[] = [
  "owner",
  "admin",
  "manager",
  "member",
  "client",
] as const;

export const ROLE_META: Record<
  WorkspaceRole,
  { label: string; description: string; rank: number }
> = {
  owner: {
    label: "Owner",
    description: "Full administrative, billing, and ownership control over the workspace.",
    rank: 5,
  },
  admin: {
    label: "Admin",
    description: "Manage workspace settings, members, projects, budgets, and audit logs.",
    rank: 4,
  },
  manager: {
    label: "Manager",
    description: "Lead projects, assign work, approve time and budgets, and manage clients.",
    rank: 3,
  },
  member: {
    label: "Member",
    description: "Collaborate on assigned projects, tasks, documents, and time tracking.",
    rank: 2,
  },
  client: {
    label: "Client",
    description: "External stakeholder with scoped access to shared projects and approvals.",
    rank: 1,
  },
};

export type Permission =
  | "workspace:view"
  | "workspace:update"
  | "workspace:delete"
  | "member:view"
  | "member:invite"
  | "member:update_role"
  | "member:remove"
  | "activity:view"
  | "project:view"
  | "project:create"
  | "project:manage"
  | "client:view"
  | "client:manage"
  | "task:view"
  | "task:create"
  | "task:edit"
  | "task:delete"
  | "milestone:manage"
  | "time:view"
  | "time:log"
  | "budget:view"
  | "budget:manage"
  | "expense:log"
  | "document:view"
  | "document:write"
  | "approval:view"
  | "approval:request"
  | "approval:decide"
  | "report:view"
  | "automation:view"
  | "automation:manage"
  | "insight:generate";

const ROLE_PERMISSIONS: Record<WorkspaceRole, ReadonlySet<Permission>> = {
  owner: new Set<Permission>([
    "workspace:view",
    "workspace:update",
    "workspace:delete",
    "member:view",
    "member:invite",
    "member:update_role",
    "member:remove",
    "activity:view",
    "project:view",
    "project:create",
    "project:manage",
    "client:view",
    "client:manage",
    "task:view",
    "task:create",
    "task:edit",
    "task:delete",
    "milestone:manage",
    "time:view",
    "time:log",
    "budget:view",
    "budget:manage",
    "expense:log",
    "document:view",
    "document:write",
    "approval:view",
    "approval:request",
    "approval:decide",
    "report:view",
    "automation:view",
    "automation:manage",
    "insight:generate",
  ]),
  admin: new Set<Permission>([
    "workspace:view",
    "workspace:update",
    "member:view",
    "member:invite",
    "member:update_role",
    "member:remove",
    "activity:view",
    "project:view",
    "project:create",
    "project:manage",
    "client:view",
    "client:manage",
    "task:view",
    "task:create",
    "task:edit",
    "task:delete",
    "milestone:manage",
    "time:view",
    "time:log",
    "budget:view",
    "budget:manage",
    "expense:log",
    "document:view",
    "document:write",
    "approval:view",
    "approval:request",
    "approval:decide",
    "report:view",
    "automation:view",
    "automation:manage",
    "insight:generate",
  ]),
  manager: new Set<Permission>([
    "workspace:view",
    "member:view",
    "member:invite",
    "activity:view",
    "project:view",
    "project:create",
    "project:manage",
    "client:view",
    "client:manage",
    "task:view",
    "task:create",
    "task:edit",
    "task:delete",
    "milestone:manage",
    "time:view",
    "time:log",
    "budget:view",
    "expense:log",
    "document:view",
    "document:write",
    "approval:view",
    "approval:request",
    "approval:decide",
    "report:view",
    "automation:view",
    "automation:manage",
    "insight:generate",
  ]),
  member: new Set<Permission>([
    "workspace:view",
    "member:view",
    "activity:view",
    "project:view",
    "client:view",
    "task:view",
    "task:create",
    "task:edit",
    "time:view",
    "time:log",
    "expense:log",
    "document:view",
    "document:write",
    "approval:view",
    "approval:request",
    "report:view",
    "automation:view",
    "insight:generate",
  ]),
  client: new Set<Permission>([
    "workspace:view",
    "project:view",
    "task:view",
    "document:view",
    "approval:view",
  ]),
};

export function hasPermission(role: WorkspaceRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function assertPermission(
  role: WorkspaceRole,
  permission: Permission,
  message = "You do not have permission to perform this action.",
): void {
  if (!hasPermission(role, permission)) {
    throw new AppError("FORBIDDEN", message);
  }
}

export function canManageMemberRole(
  actorRole: WorkspaceRole,
  currentRole: WorkspaceRole,
  nextRole?: WorkspaceRole,
): boolean {
  if (!hasPermission(actorRole, "member:update_role")) {
    return false;
  }
  if (actorRole === "owner") {
    return true;
  }
  if (currentRole === "owner" || nextRole === "owner") {
    return false;
  }
  return true;
}

export function getAssignableRoles(actorRole: WorkspaceRole): WorkspaceRole[] {
  if (actorRole === "owner") {
    return ["owner", "admin", "manager", "member", "client"];
  }
  if (actorRole === "admin") {
    return ["admin", "manager", "member", "client"];
  }
  if (actorRole === "manager") {
    return ["member", "client"];
  }
  return [];
}
