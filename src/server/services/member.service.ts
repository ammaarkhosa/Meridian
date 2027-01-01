import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  type InvitationStatus,
  organizationInvitations,
  organizationMembers,
  organizations,
  user,
  userProfiles,
  type WorkspaceRole,
} from "@/db/schema";
import { type InviteMemberInput } from "@/lib/validations/workspace";
import { AppError } from "@/server/lib/errors";
import { createId, createSecureToken } from "@/server/lib/ids";
import {
  assertPermission,
  canManageMemberRole,
  getAssignableRoles,
  hasPermission,
  ROLE_META,
} from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

const INVITE_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export type WorkspaceMemberItem = {
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: WorkspaceRole;
  title: string | null;
  status: "active" | "suspended";
  joinedAt: Date;
};

export type WorkspaceInvitationItem = {
  id: string;
  email: string;
  role: WorkspaceRole;
  token: string;
  status: InvitationStatus;
  expiresAt: Date;
  createdAt: Date;
  invitedByName: string | null;
};

export type PublicInvitationPreview = {
  id: string;
  email: string;
  role: WorkspaceRole;
  status: InvitationStatus;
  expiresAt: Date;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  invitedByName: string | null;
};

export async function listWorkspaceMembersAndInvitations(
  actorId: string,
  organizationId: string,
): Promise<{
  members: WorkspaceMemberItem[];
  invitations: WorkspaceInvitationItem[];
}> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "member:view");

  const memberRows = await db
    .select({
      id: organizationMembers.id,
      userId: organizationMembers.userId,
      name: user.name,
      email: user.email,
      image: user.image,
      role: organizationMembers.role,
      title: organizationMembers.title,
      status: organizationMembers.status,
      joinedAt: organizationMembers.joinedAt,
    })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.organizationId, organizationId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .orderBy(asc(organizationMembers.joinedAt))
    .limit(500);

  // Sort by role rank descending, then name ascending
  memberRows.sort((a, b) => {
    const rankDiff = ROLE_META[b.role].rank - ROLE_META[a.role].rank;
    return rankDiff !== 0 ? rankDiff : a.name.localeCompare(b.name);
  });

  if (!hasPermission(membership.role, "member:invite")) {
    return { members: memberRows, invitations: [] };
  }

  const inviteRows = await db
    .select({
      id: organizationInvitations.id,
      email: organizationInvitations.email,
      role: organizationInvitations.role,
      token: organizationInvitations.token,
      status: organizationInvitations.status,
      expiresAt: organizationInvitations.expiresAt,
      createdAt: organizationInvitations.createdAt,
      invitedByName: user.name,
    })
    .from(organizationInvitations)
    .leftJoin(user, eq(organizationInvitations.invitedById, user.id))
    .where(
      and(
        eq(organizationInvitations.organizationId, organizationId),
        eq(organizationInvitations.status, "pending"),
      ),
    )
    .orderBy(desc(organizationInvitations.createdAt))
    .limit(200);

  const now = Date.now();
  const activeInvitations = inviteRows.filter((inv) => inv.expiresAt.getTime() > now);

  return {
    members: memberRows,
    invitations: activeInvitations,
  };
}

export async function inviteMember(
  actorId: string,
  input: InviteMemberInput,
): Promise<{ id: string; email: string; role: WorkspaceRole; token: string; invitePath: string }> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(
    membership.role,
    "member:invite",
    "You do not have permission to invite members to this workspace.",
  );

  const assignable = getAssignableRoles(membership.role);
  if (!assignable.includes(input.role)) {
    throw new AppError(
      "FORBIDDEN",
      `Your role (${ROLE_META[membership.role].label}) cannot invite members as ${ROLE_META[input.role].label}.`,
    );
  }

  // Check if user with this email is already an active member
  const [existingMember] = await db
    .select({ id: organizationMembers.id })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.organizationId, organization.id),
        eq(organizationMembers.status, "active"),
        sql`lower(${user.email}) = ${input.email}`,
      ),
    )
    .limit(1);

  if (existingMember) {
    throw new AppError("CONFLICT", `${input.email} is already a member of this workspace.`);
  }

  return db.transaction(async (tx) => {
    // Supersede any older pending invites for the same email in this workspace.
    await tx
      .update(organizationInvitations)
      .set({ status: "revoked" })
      .where(
        and(
          eq(organizationInvitations.organizationId, organization.id),
          eq(organizationInvitations.email, input.email),
          eq(organizationInvitations.status, "pending"),
        ),
      );

    const token = createSecureToken();
    const inviteId = createId("inv");
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    await tx.insert(organizationInvitations).values({
      id: inviteId,
      organizationId: organization.id,
      email: input.email,
      role: input.role,
      token,
      status: "pending",
      invitedById: actorId,
      expiresAt,
    });

    await recordActivity(
      {
        organizationId: organization.id,
        actorId,
        entityType: "invitation",
        entityId: inviteId,
        action: "member.invited",
        summary: `Invited ${input.email} as ${ROLE_META[input.role].label}`,
        metadata: { email: input.email, role: input.role },
      },
      tx,
    );

    return {
      id: inviteId,
      email: input.email,
      role: input.role,
      token,
      invitePath: `/invite/${token}`,
    };
  });
}

export async function revokeInvitation(
  actorId: string,
  organizationId: string,
  invitationId: string,
): Promise<void> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "member:invite",
    "You do not have permission to revoke invitations.",
  );

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(organizationInvitations)
      .set({ status: "revoked" })
      .where(
        and(
          eq(organizationInvitations.id, invitationId),
          eq(organizationInvitations.organizationId, organizationId),
          eq(organizationInvitations.status, "pending"),
        ),
      )
      .returning();

    if (!updated) {
      throw new AppError("NOT_FOUND", "Pending invitation not found.");
    }

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "invitation",
        entityId: updated.id,
        action: "invitation.revoked",
        summary: `Revoked invitation for ${updated.email}`,
        metadata: { email: updated.email, role: updated.role },
      },
      tx,
    );
  });
}

export async function getInvitationByToken(token: string): Promise<PublicInvitationPreview | null> {
  const [row] = await db
    .select({
      id: organizationInvitations.id,
      email: organizationInvitations.email,
      role: organizationInvitations.role,
      status: organizationInvitations.status,
      expiresAt: organizationInvitations.expiresAt,
      orgId: organizations.id,
      orgName: organizations.name,
      orgSlug: organizations.slug,
      invitedByName: user.name,
    })
    .from(organizationInvitations)
    .innerJoin(organizations, eq(organizationInvitations.organizationId, organizations.id))
    .leftJoin(user, eq(organizationInvitations.invitedById, user.id))
    .where(eq(organizationInvitations.token, token))
    .limit(1);

  if (!row) return null;

  const isExpired = row.status === "pending" && row.expiresAt.getTime() <= Date.now();
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: isExpired ? "expired" : row.status,
    expiresAt: row.expiresAt,
    organization: {
      id: row.orgId,
      name: row.orgName,
      slug: row.orgSlug,
    },
    invitedByName: row.invitedByName,
  };
}

export async function acceptInvitation(
  userId: string,
  userEmail: string,
  token: string,
): Promise<{ organizationSlug: string; organizationName: string }> {
  return db.transaction(async (tx) => {
    const [inv] = await tx
      .select({
        invitation: organizationInvitations,
        organization: organizations,
      })
      .from(organizationInvitations)
      .innerJoin(organizations, eq(organizationInvitations.organizationId, organizations.id))
      .where(eq(organizationInvitations.token, token))
      .limit(1);

    if (!inv) {
      throw new AppError("NOT_FOUND", "This invitation link is invalid.");
    }

    if (inv.invitation.status !== "pending") {
      throw new AppError("CONFLICT", `This invitation has already been ${inv.invitation.status}.`);
    }

    if (inv.invitation.expiresAt.getTime() <= Date.now()) {
      await tx
        .update(organizationInvitations)
        .set({ status: "expired" })
        .where(
          and(
            eq(organizationInvitations.id, inv.invitation.id),
            eq(organizationInvitations.organizationId, inv.organization.id),
          ),
        );
      throw new AppError("CONFLICT", "This invitation has expired. Ask an admin for a new link.");
    }

    if (userEmail.trim().toLowerCase() !== inv.invitation.email.trim().toLowerCase()) {
      throw new AppError(
        "FORBIDDEN",
        `This invitation was sent to ${inv.invitation.email}. Sign in with that account to accept.`,
      );
    }

    const [existingMember] = await tx
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .where(
        and(
          eq(organizationMembers.organizationId, inv.organization.id),
          eq(organizationMembers.userId, userId),
        ),
      )
      .limit(1);

    if (existingMember) {
      await tx
        .update(organizationMembers)
        .set({ status: "active", role: inv.invitation.role })
        .where(
          and(
            eq(organizationMembers.id, existingMember.id),
            eq(organizationMembers.organizationId, inv.organization.id),
          ),
        );
    } else {
      await tx.insert(organizationMembers).values({
        id: createId("mem"),
        organizationId: inv.organization.id,
        userId,
        role: inv.invitation.role,
        status: "active",
      });
    }

    await tx
      .update(organizationInvitations)
      .set({ status: "accepted", acceptedAt: new Date() })
      .where(
        and(
          eq(organizationInvitations.id, inv.invitation.id),
          eq(organizationInvitations.organizationId, inv.organization.id),
        ),
      );

    await tx
      .insert(userProfiles)
      .values({ userId, defaultOrganizationId: inv.organization.id })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: { defaultOrganizationId: inv.organization.id },
      });

    await recordActivity(
      {
        organizationId: inv.organization.id,
        actorId: userId,
        entityType: "member",
        entityId: userId,
        action: "member.joined",
        summary: `Joined workspace as ${ROLE_META[inv.invitation.role].label}`,
        metadata: { email: userEmail.toLowerCase(), role: inv.invitation.role },
      },
      tx,
    );

    return {
      organizationSlug: inv.organization.slug,
      organizationName: inv.organization.name,
    };
  });
}

export async function updateMemberRole(
  actorId: string,
  organizationId: string,
  memberId: string,
  nextRole: WorkspaceRole,
): Promise<void> {
  const { membership: actorMembership } = await requireWorkspaceContextById(
    actorId,
    organizationId,
  );

  const [target] = await db
    .select({
      member: organizationMembers,
      userName: user.name,
      userEmail: user.email,
    })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.id, memberId),
        eq(organizationMembers.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new AppError("NOT_FOUND", "Workspace member not found.");
  }

  if (!canManageMemberRole(actorMembership.role, target.member.role, nextRole)) {
    throw new AppError("FORBIDDEN", "You do not have permission to assign this role.");
  }

  if (target.member.role === nextRole) {
    return;
  }

  await db.transaction(async (tx) => {
    if (target.member.role === "owner" && nextRole !== "owner") {
      const [ownerCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.organizationId, organizationId),
            eq(organizationMembers.role, "owner"),
            eq(organizationMembers.status, "active"),
          ),
        );

      if ((ownerCount?.count ?? 0) <= 1) {
        throw new AppError(
          "CONFLICT",
          "A workspace must keep at least one Owner. Promote another Owner first.",
        );
      }
    }

    await tx
      .update(organizationMembers)
      .set({ role: nextRole })
      .where(
        and(
          eq(organizationMembers.id, target.member.id),
          eq(organizationMembers.organizationId, organizationId),
        ),
      );

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "member",
        entityId: target.member.id,
        action: "member.role_changed",
        summary: `Changed ${target.userName}'s role from ${ROLE_META[target.member.role].label} to ${ROLE_META[nextRole].label}`,
        metadata: {
          memberUserId: target.member.userId,
          previousRole: target.member.role,
          nextRole,
        },
      },
      tx,
    );
  });
}

export async function removeMember(
  actorId: string,
  organizationId: string,
  memberId: string,
): Promise<{ removedSelf: boolean }> {
  const { membership: actorMembership } = await requireWorkspaceContextById(
    actorId,
    organizationId,
  );

  const [target] = await db
    .select({
      member: organizationMembers,
      userName: user.name,
      userEmail: user.email,
    })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.id, memberId),
        eq(organizationMembers.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!target) {
    throw new AppError("NOT_FOUND", "Workspace member not found.");
  }

  const isSelf = target.member.userId === actorId;
  if (!isSelf) {
    assertPermission(
      actorMembership.role,
      "member:remove",
      "You do not have permission to remove members.",
    );
    if (target.member.role === "owner" && actorMembership.role !== "owner") {
      throw new AppError("FORBIDDEN", "Only an Owner can remove another Owner.");
    }
  }

  await db.transaction(async (tx) => {
    if (target.member.role === "owner") {
      const [ownerCount] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.organizationId, organizationId),
            eq(organizationMembers.role, "owner"),
            eq(organizationMembers.status, "active"),
          ),
        );

      if ((ownerCount?.count ?? 0) <= 1) {
        throw new AppError(
          "CONFLICT",
          "Cannot remove the last Owner of a workspace. Transfer ownership first.",
        );
      }
    }

    await tx
      .delete(organizationMembers)
      .where(
        and(
          eq(organizationMembers.id, target.member.id),
          eq(organizationMembers.organizationId, organizationId),
        ),
      );

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "member",
        entityId: target.member.id,
        action: isSelf ? "member.left" : "member.removed",
        summary: isSelf
          ? `${target.userName} left the workspace`
          : `Removed ${target.userName} (${target.userEmail}) from the workspace`,
        metadata: { memberUserId: target.member.userId, role: target.member.role },
      },
      tx,
    );
  });

  return { removedSelf: isSelf };
}
