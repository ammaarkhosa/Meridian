import "server-only";

import { and, desc, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  documents,
  type DocumentStatus,
  documentVersions,
  type DocumentVisibility,
  projectMembers,
  projects,
  user,
} from "@/db/schema";
import { type CreateDocumentInput, type UpdateDocumentInput } from "@/lib/validations/governance";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission, hasPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

export type DocumentListItem = {
  id: string;
  projectId: string | null;
  projectKey: string | null;
  projectName: string | null;
  title: string;
  category: string;
  status: DocumentStatus;
  visibility: DocumentVisibility;
  currentVersionNumber: number;
  updatedByName: string | null;
  updatedAt: Date;
  createdAt: Date;
};

export type DocumentVersionItem = {
  id: string;
  versionNumber: number;
  title: string;
  content: string;
  changeSummary: string | null;
  createdByName: string | null;
  createdAt: Date;
};

export type DocumentDetail = DocumentListItem & {
  content: string;
  versions: DocumentVersionItem[];
  canEdit: boolean;
  canDelete: boolean;
};

export async function listDocuments(
  actorId: string,
  organizationId: string,
  options?: { projectId?: string },
): Promise<DocumentListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "document:view");

  const filters = [eq(documents.organizationId, organizationId)];
  if (options?.projectId) {
    filters.push(eq(documents.projectId, options.projectId));
  }

  // External client stakeholders may ONLY view client_shared documents on their assigned projects.
  if (membership.role === "client") {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    if (assigned.length === 0) return [];
    filters.push(eq(documents.visibility, "client_shared"));
    filters.push(
      inArray(
        documents.projectId,
        assigned.map((a) => a.projectId),
      ),
    );
  }

  const rows = await db
    .select({
      doc: documents,
      projectKey: projects.key,
      projectName: projects.name,
      updatedByName: user.name,
    })
    .from(documents)
    .leftJoin(projects, eq(documents.projectId, projects.id))
    .leftJoin(user, eq(documents.updatedById, user.id))
    .where(and(...filters))
    .orderBy(desc(documents.updatedAt))
    .limit(250);

  return rows.map((r) => ({
    id: r.doc.id,
    projectId: r.doc.projectId,
    projectKey: r.projectKey,
    projectName: r.projectName,
    title: r.doc.title,
    category: r.doc.category,
    status: r.doc.status,
    visibility: r.doc.visibility,
    currentVersionNumber: r.doc.currentVersionNumber,
    updatedByName: r.updatedByName,
    updatedAt: r.doc.updatedAt,
    createdAt: r.doc.createdAt,
  }));
}

export async function getDocumentDetail(
  actorId: string,
  organizationId: string,
  documentId: string,
): Promise<DocumentDetail | null> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "document:view");

  const [row] = await db
    .select({
      doc: documents,
      projectKey: projects.key,
      projectName: projects.name,
      updatedByName: user.name,
    })
    .from(documents)
    .leftJoin(projects, eq(documents.projectId, projects.id))
    .leftJoin(user, eq(documents.updatedById, user.id))
    .where(and(eq(documents.id, documentId), eq(documents.organizationId, organizationId)))
    .limit(1);

  if (!row) return null;

  if (membership.role === "client") {
    if (row.doc.visibility !== "client_shared" || !row.doc.projectId) {
      return null;
    }
    const [pm] = await db
      .select({ id: projectMembers.id })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.projectId, row.doc.projectId), eq(projectMembers.userId, actorId)),
      )
      .limit(1);
    if (!pm) return null;
  }

  const versionRows = await db
    .select({
      ver: documentVersions,
      authorName: user.name,
    })
    .from(documentVersions)
    .leftJoin(user, eq(documentVersions.createdById, user.id))
    .where(
      and(
        eq(documentVersions.documentId, row.doc.id),
        eq(documentVersions.organizationId, organizationId),
      ),
    )
    .orderBy(desc(documentVersions.versionNumber))
    .limit(100);

  const canEdit = hasPermission(membership.role, "document:write");
  const canDelete =
    hasPermission(membership.role, "project:manage") || row.doc.createdById === actorId;

  return {
    id: row.doc.id,
    projectId: row.doc.projectId,
    projectKey: row.projectKey,
    projectName: row.projectName,
    title: row.doc.title,
    category: row.doc.category,
    status: row.doc.status,
    visibility: row.doc.visibility,
    currentVersionNumber: row.doc.currentVersionNumber,
    content: row.doc.content,
    updatedByName: row.updatedByName,
    updatedAt: row.doc.updatedAt,
    createdAt: row.doc.createdAt,
    versions: versionRows.map((v) => ({
      id: v.ver.id,
      versionNumber: v.ver.versionNumber,
      title: v.ver.title,
      content: v.ver.content,
      changeSummary: v.ver.changeSummary,
      createdByName: v.authorName,
      createdAt: v.ver.createdAt,
    })),
    canEdit,
    canDelete,
  };
}

export async function createDocument(
  actorId: string,
  input: CreateDocumentInput,
): Promise<typeof documents.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "document:write",
    "You do not have permission to create documents.",
  );

  const projectId = input.projectId || null;
  if (projectId) {
    const [proj] = await db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.organizationId, input.organizationId)))
      .limit(1);
    if (!proj) {
      throw new AppError("NOT_FOUND", "Selected project does not belong to this workspace.");
    }
  }

  return db.transaction(async (tx) => {
    const docId = createId("doc");
    const [created] = await tx
      .insert(documents)
      .values({
        id: docId,
        organizationId: input.organizationId,
        projectId,
        title: input.title,
        category: input.category,
        status: input.status,
        visibility: input.visibility,
        currentVersionNumber: 1,
        content: input.content,
        createdById: actorId,
        updatedById: actorId,
      })
      .returning();

    await tx.insert(documentVersions).values({
      id: createId("ver"),
      organizationId: input.organizationId,
      documentId: docId,
      versionNumber: 1,
      title: input.title,
      content: input.content,
      changeSummary: input.changeSummary || "Initial version",
      createdById: actorId,
    });

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "document",
        entityId: docId,
        action: "document.created",
        summary: `Created document "${created.title}" (v1)`,
        metadata: { projectId, category: created.category, visibility: created.visibility },
      },
      tx,
    );

    return created;
  });
}

export async function updateDocument(
  actorId: string,
  input: UpdateDocumentInput,
): Promise<{ document: typeof documents.$inferSelect; versionCreated: boolean }> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "document:write",
    "You do not have permission to edit documents.",
  );

  const [current] = await db
    .select()
    .from(documents)
    .where(
      and(eq(documents.id, input.documentId), eq(documents.organizationId, input.organizationId)),
    )
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Document not found.");
  }

  const contentOrTitleChanged = current.title !== input.title || current.content !== input.content;
  const nextVersionNumber = contentOrTitleChanged
    ? current.currentVersionNumber + 1
    : current.currentVersionNumber;

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(documents)
      .set({
        title: input.title,
        category: input.category,
        status: input.status,
        visibility: input.visibility,
        content: input.content,
        currentVersionNumber: nextVersionNumber,
        updatedById: actorId,
      })
      .where(and(eq(documents.id, current.id), eq(documents.organizationId, input.organizationId)))
      .returning();

    if (contentOrTitleChanged) {
      await tx.insert(documentVersions).values({
        id: createId("ver"),
        organizationId: input.organizationId,
        documentId: current.id,
        versionNumber: nextVersionNumber,
        title: input.title,
        content: input.content,
        changeSummary: input.changeSummary || `Updated to v${nextVersionNumber}`,
        createdById: actorId,
      });
    }

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "document",
        entityId: current.id,
        action: contentOrTitleChanged ? "document.version_created" : "document.updated",
        summary: contentOrTitleChanged
          ? `Saved v${nextVersionNumber} of "${row.title}"`
          : `Updated metadata on "${row.title}"`,
        metadata: {
          versionNumber: nextVersionNumber,
          status: row.status,
          visibility: row.visibility,
        },
      },
      tx,
    );

    return row;
  });

  return { document: updated, versionCreated: contentOrTitleChanged };
}

/** Restores an older version by creating a new forward revision so history stays immutable. */
export async function restoreDocumentVersion(
  actorId: string,
  organizationId: string,
  documentId: string,
  versionId: string,
): Promise<{ versionNumber: number }> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "document:write",
    "You do not have permission to restore document versions.",
  );

  const [current] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.organizationId, organizationId)))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Document not found.");
  }

  const [targetVersion] = await db
    .select()
    .from(documentVersions)
    .where(
      and(
        eq(documentVersions.id, versionId),
        eq(documentVersions.documentId, current.id),
        eq(documentVersions.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!targetVersion) {
    throw new AppError("NOT_FOUND", "Document version not found.");
  }

  const nextVersionNumber = current.currentVersionNumber + 1;

  await db.transaction(async (tx) => {
    await tx
      .update(documents)
      .set({
        title: targetVersion.title,
        content: targetVersion.content,
        currentVersionNumber: nextVersionNumber,
        updatedById: actorId,
      })
      .where(and(eq(documents.id, current.id), eq(documents.organizationId, organizationId)));

    await tx.insert(documentVersions).values({
      id: createId("ver"),
      organizationId,
      documentId: current.id,
      versionNumber: nextVersionNumber,
      title: targetVersion.title,
      content: targetVersion.content,
      changeSummary: `Restored from v${targetVersion.versionNumber}`,
      createdById: actorId,
    });

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "document",
        entityId: current.id,
        action: "document.version_restored",
        summary: `Restored "${targetVersion.title}" from v${targetVersion.versionNumber} as v${nextVersionNumber}`,
        metadata: { restoredFrom: targetVersion.versionNumber, versionNumber: nextVersionNumber },
      },
      tx,
    );
  });

  return { versionNumber: nextVersionNumber };
}

export async function deleteDocument(
  actorId: string,
  organizationId: string,
  documentId: string,
): Promise<void> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);

  const [current] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.organizationId, organizationId)))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Document not found.");
  }

  const canDelete =
    hasPermission(membership.role, "project:manage") || current.createdById === actorId;
  if (!canDelete) {
    throw new AppError("FORBIDDEN", "You do not have permission to delete this document.");
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(documents)
      .where(and(eq(documents.id, current.id), eq(documents.organizationId, organizationId)));
    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "document",
        entityId: current.id,
        action: "document.deleted",
        summary: `Deleted document "${current.title}"`,
        metadata: { projectId: current.projectId },
      },
      tx,
    );
  });
}
