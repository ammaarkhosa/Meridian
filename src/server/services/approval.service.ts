import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import {
  type ApprovalEntityType,
  approvals,
  type ApprovalStatus,
  documents,
  milestones,
  organizationMembers,
  projectMembers,
  projects,
  user,
} from "@/db/schema";
import {
  APPROVAL_STATUS_META,
  type CreateApprovalInput,
  type DecideApprovalInput,
} from "@/lib/validations/governance";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { evaluateAutomations } from "./automation.service";
import { createNotification } from "./notification.service";
import { requireWorkspaceContextById } from "./organization.service";

export type ApprovalListItem = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  documentId: string | null;
  documentTitle: string | null;
  milestoneId: string | null;
  milestoneName: string | null;
  entityType: ApprovalEntityType;
  title: string;
  description: string | null;
  status: ApprovalStatus;
  requestedBy: { id: string; name: string } | null;
  approver: { id: string; name: string } | null;
  decidedBy: { id: string; name: string } | null;
  dueDate: string | null;
  decisionNote: string | null;
  decidedAt: Date | null;
  createdAt: Date;
};

export async function listApprovals(
  actorId: string,
  organizationId: string,
): Promise<ApprovalListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "approval:view");

  const filters = [eq(approvals.organizationId, organizationId)];

  // External clients ONLY see approvals on projects they are explicitly assigned to.
  if (membership.role === "client") {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    if (assigned.length === 0) return [];
    filters.push(
      inArray(
        approvals.projectId,
        assigned.map((a) => a.projectId),
      ),
    );
  }

  const [rows, usersRows] = await Promise.all([
    db
      .select({
        approval: approvals,
        projectKey: projects.key,
        projectName: projects.name,
        documentTitle: documents.title,
        milestoneName: milestones.name,
      })
      .from(approvals)
      .innerJoin(projects, eq(approvals.projectId, projects.id))
      .leftJoin(documents, eq(approvals.documentId, documents.id))
      .leftJoin(milestones, eq(approvals.milestoneId, milestones.id))
      .where(and(...filters))
      .orderBy(desc(approvals.createdAt))
      .limit(250),
    db
      .select({ id: user.id, name: user.name })
      .from(organizationMembers)
      .innerJoin(user, eq(organizationMembers.userId, user.id))
      .where(eq(organizationMembers.organizationId, organizationId))
      .limit(500),
  ]);

  const userMap = new Map(usersRows.map((u) => [u.id, u.name]));

  return rows.map((r) => ({
    id: r.approval.id,
    projectId: r.approval.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    documentId: r.approval.documentId,
    documentTitle: r.documentTitle,
    milestoneId: r.approval.milestoneId,
    milestoneName: r.milestoneName,
    entityType: r.approval.entityType,
    title: r.approval.title,
    description: r.approval.description,
    status: r.approval.status,
    requestedBy: r.approval.requestedById
      ? {
          id: r.approval.requestedById,
          name: userMap.get(r.approval.requestedById) ?? "Unknown",
        }
      : null,
    approver: r.approval.approverId
      ? { id: r.approval.approverId, name: userMap.get(r.approval.approverId) ?? "Unknown" }
      : null,
    decidedBy: r.approval.decidedById
      ? { id: r.approval.decidedById, name: userMap.get(r.approval.decidedById) ?? "Unknown" }
      : null,
    dueDate: r.approval.dueDate,
    decisionNote: r.approval.decisionNote,
    decidedAt: r.approval.decidedAt,
    createdAt: r.approval.createdAt,
  }));
}

export async function createApprovalRequest(
  actorId: string,
  input: CreateApprovalInput,
): Promise<typeof approvals.$inferSelect> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );
  assertPermission(
    membership.role,
    "approval:request",
    "You do not have permission to request approvals.",
  );

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);

  if (!project) {
    throw new AppError("NOT_FOUND", "Project not found.");
  }

  const [approverMember] = await db
    .select({ userId: organizationMembers.userId, name: user.name })
    .from(organizationMembers)
    .innerJoin(user, eq(organizationMembers.userId, user.id))
    .where(
      and(
        eq(organizationMembers.organizationId, input.organizationId),
        eq(organizationMembers.userId, input.approverId),
        eq(organizationMembers.status, "active"),
      ),
    )
    .limit(1);

  if (!approverMember) {
    throw new AppError("NOT_FOUND", "Selected approver is not an active workspace member.");
  }

  const documentId = input.documentId || null;
  if (documentId) {
    const [doc] = await db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.organizationId, input.organizationId)))
      .limit(1);
    if (!doc) throw new AppError("NOT_FOUND", "Linked document not found.");
  }

  const milestoneId = input.milestoneId || null;
  if (milestoneId) {
    const [ms] = await db
      .select({ id: milestones.id })
      .from(milestones)
      .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, project.id)))
      .limit(1);
    if (!ms) throw new AppError("NOT_FOUND", "Linked milestone not found in this project.");
  }

  return db.transaction(async (tx) => {
    const approvalId = createId("apr");
    const [created] = await tx
      .insert(approvals)
      .values({
        id: approvalId,
        organizationId: input.organizationId,
        projectId: project.id,
        documentId,
        milestoneId,
        entityType: input.entityType,
        title: input.title,
        description: input.description || null,
        status: "pending",
        requestedById: actorId,
        approverId: input.approverId,
        dueDate: input.dueDate || null,
      })
      .returning();

    if (documentId) {
      await tx
        .update(documents)
        .set({ status: "in_review" })
        .where(
          and(eq(documents.id, documentId), eq(documents.organizationId, input.organizationId)),
        );
    }

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "approval",
        entityId: approvalId,
        action: "approval.requested",
        summary: `Requested approval for "${created.title}" from ${approverMember.name}`,
        metadata: { projectId: project.id, projectKey: project.key, approverId: input.approverId },
      },
      tx,
    );

    await createNotification(
      {
        organizationId: input.organizationId,
        userId: input.approverId,
        actorId,
        type: "approval_requested",
        title: `Approval requested: ${created.title}`,
        body: `${project.key} · ${project.name}`,
        href: routes.workspaceApprovals(organization.slug),
      },
      tx,
    );

    return created;
  });
}

export async function decideApproval(
  actorId: string,
  input: DecideApprovalInput,
): Promise<typeof approvals.$inferSelect> {
  const { organization, membership } = await requireWorkspaceContextById(
    actorId,
    input.organizationId,
  );

  const [existing] = await db
    .select({ approval: approvals, projectKey: projects.key, projectName: projects.name })
    .from(approvals)
    .innerJoin(projects, eq(approvals.projectId, projects.id))
    .where(
      and(eq(approvals.id, input.approvalId), eq(approvals.organizationId, input.organizationId)),
    )
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Approval request not found.");
  }

  const isDesignatedApprover = existing.approval.approverId === actorId;
  const hasGlobalApprovalRight = hasPermission(membership.role, "approval:decide");
  if (!isDesignatedApprover && !hasGlobalApprovalRight) {
    throw new AppError(
      "FORBIDDEN",
      "Only the designated approver or a workspace Manager/Admin/Owner can decide this approval.",
    );
  }

  if (existing.approval.status !== "pending") {
    throw new AppError(
      "CONFLICT",
      `This approval has already been marked ${APPROVAL_STATUS_META[existing.approval.status].label}.`,
    );
  }

  const decided = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(approvals)
      .set({
        status: input.decision,
        decisionNote: input.decisionNote || null,
        decidedById: actorId,
        decidedAt: new Date(),
      })
      .where(
        and(
          eq(approvals.id, existing.approval.id),
          eq(approvals.organizationId, input.organizationId),
        ),
      )
      .returning();

    // Synchronize linked document status automatically
    if (existing.approval.documentId) {
      await tx
        .update(documents)
        .set({
          status: input.decision === "approved" ? "approved" : "draft",
        })
        .where(
          and(
            eq(documents.id, existing.approval.documentId),
            eq(documents.organizationId, input.organizationId),
          ),
        );
    }

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "approval",
        entityId: updated.id,
        action: `approval.${input.decision}`,
        summary: `Marked approval "${updated.title}" as ${APPROVAL_STATUS_META[input.decision].label}`,
        metadata: {
          projectId: updated.projectId,
          decision: input.decision,
          decisionNote: input.decisionNote || null,
        },
      },
      tx,
    );

    if (existing.approval.requestedById) {
      await createNotification(
        {
          organizationId: input.organizationId,
          userId: existing.approval.requestedById,
          actorId,
          type: "approval_decided",
          title: `${APPROVAL_STATUS_META[input.decision].label}: ${updated.title}`,
          body: input.decisionNote || `${existing.projectKey} · ${existing.projectName}`,
          href: routes.workspaceApprovals(organization.slug),
        },
        tx,
      );
    }

    return updated;
  });

  await evaluateAutomations({
    type: "approval_decided",
    organizationId: input.organizationId,
    organizationSlug: organization.slug,
    projectId: decided.projectId,
    projectKey: existing.projectKey,
    projectName: existing.projectName,
    actorId,
    approvalId: decided.id,
    approvalTitle: decided.title,
    decision: input.decision,
  });

  return decided;
}

export async function cancelApproval(
  actorId: string,
  organizationId: string,
  approvalId: string,
): Promise<void> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [existing] = await db
    .select()
    .from(approvals)
    .where(and(eq(approvals.id, approvalId), eq(approvals.organizationId, organizationId)))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", "Approval request not found.");
  }

  const canCancel =
    existing.requestedById === actorId || hasPermission(membership.role, "approval:decide");
  if (!canCancel) {
    throw new AppError("FORBIDDEN", "You do not have permission to cancel this approval.");
  }

  if (existing.status !== "pending") {
    throw new AppError("CONFLICT", "Only pending approval requests can be canceled.");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(approvals)
      .set({ status: "canceled" })
      .where(and(eq(approvals.id, existing.id), eq(approvals.organizationId, organizationId)));

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "approval",
        entityId: existing.id,
        action: "approval.canceled",
        summary: `Canceled approval request "${existing.title}"`,
        metadata: { projectId: existing.projectId },
      },
      tx,
    );
  });
}
