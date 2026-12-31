import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { type Database, db, type Transaction } from "@/db";
import { activityLogs, user } from "@/db/schema";
import { createId } from "@/server/lib/ids";

export type RecordActivityInput = {
  organizationId: string;
  actorId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  metadata?: Record<string, unknown>;
};

export type ActivityItem = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  actor: {
    id: string;
    name: string;
    email: string;
    image: string | null;
  } | null;
};

/**
 * Writes an audit event. Pass a `Transaction` when calling inside a domain
 * mutation so the audit entry commits or rolls back atomically with the change.
 */
export async function recordActivity(
  input: RecordActivityInput,
  executor: Database | Transaction = db,
): Promise<void> {
  await executor.insert(activityLogs).values({
    id: createId("act"),
    organizationId: input.organizationId,
    actorId: input.actorId,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    summary: input.summary,
    metadata: input.metadata ?? {},
  });
}

export async function listWorkspaceActivity(
  organizationId: string,
  options?: { limit?: number; entityType?: string; entityId?: string },
): Promise<ActivityItem[]> {
  const limit = Math.min(Math.max(options?.limit ?? 30, 1), 100);
  const filters = [eq(activityLogs.organizationId, organizationId)];
  if (options?.entityType) {
    filters.push(eq(activityLogs.entityType, options.entityType));
  }
  if (options?.entityId) {
    filters.push(eq(activityLogs.entityId, options.entityId));
  }

  const rows = await db
    .select({
      id: activityLogs.id,
      entityType: activityLogs.entityType,
      entityId: activityLogs.entityId,
      action: activityLogs.action,
      summary: activityLogs.summary,
      metadata: activityLogs.metadata,
      createdAt: activityLogs.createdAt,
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorImage: user.image,
    })
    .from(activityLogs)
    .leftJoin(user, eq(activityLogs.actorId, user.id))
    .where(and(...filters))
    .orderBy(desc(activityLogs.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    entityType: row.entityType,
    entityId: row.entityId,
    action: row.action,
    summary: row.summary,
    metadata: row.metadata,
    createdAt: row.createdAt,
    actor: row.actorId
      ? {
          id: row.actorId,
          name: row.actorName ?? "Unknown user",
          email: row.actorEmail ?? "",
          image: row.actorImage,
        }
      : null,
  }));
}
