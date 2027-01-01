import "server-only";

import { and, asc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { type ClientPipelineStage, clients, type ClientStatus, projects } from "@/db/schema";
import {
  CLIENT_PIPELINE_STAGE_META,
  type CreateClientInput,
  type UpdateClientInput,
  type UpdateClientPipelineInput,
} from "@/lib/validations/client";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

export type ClientListItem = {
  id: string;
  name: string;
  code: string;
  industry: string | null;
  website: string | null;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  billingEmail: string | null;
  currency: string | null;
  status: ClientStatus;
  pipelineStage: ClientPipelineStage;
  dealValueCents: number | null;
  notes: string | null;
  projectCount: number;
  activeProjectCount: number;
  createdAt: Date;
  updatedAt: Date;
};

function isUniqueError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: string; cause?: { code?: string } }).code;
  const causeCode = (error as { cause?: { code?: string } }).cause?.code;
  return code === "23505" || causeCode === "23505";
}

export async function listClients(
  actorId: string,
  organizationId: string,
  options?: { status?: ClientStatus },
): Promise<ClientListItem[]> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "client:view",
    "You do not have permission to view workspace clients.",
  );

  const filters = [eq(clients.organizationId, organizationId)];
  if (options?.status) {
    filters.push(eq(clients.status, options.status));
  }

  const [clientRows, projectCounts] = await Promise.all([
    db
      .select()
      .from(clients)
      .where(and(...filters))
      .orderBy(asc(clients.name))
      .limit(250),
    db
      .select({
        clientId: projects.clientId,
        total: sql<number>`count(*)::int`,
        active: sql<number>`count(*) filter (where ${projects.status} = 'active')::int`,
      })
      .from(projects)
      .where(eq(projects.organizationId, organizationId))
      .groupBy(projects.clientId),
  ]);

  const countMap = new Map(
    projectCounts
      .filter((r): r is { clientId: string; total: number; active: number } => Boolean(r.clientId))
      .map((r) => [r.clientId, { total: r.total, active: r.active }]),
  );

  return clientRows.map((c) => {
    const counts = countMap.get(c.id);
    return {
      id: c.id,
      name: c.name,
      code: c.code,
      industry: c.industry,
      website: c.website,
      primaryContactName: c.primaryContactName,
      primaryContactEmail: c.primaryContactEmail,
      primaryContactPhone: c.primaryContactPhone,
      billingEmail: c.billingEmail,
      currency: c.currency,
      status: c.status,
      pipelineStage: c.pipelineStage,
      dealValueCents: c.dealValueCents,
      notes: c.notes,
      projectCount: counts?.total ?? 0,
      activeProjectCount: counts?.active ?? 0,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  });
}

export async function getClientById(
  actorId: string,
  organizationId: string,
  clientId: string,
): Promise<typeof clients.$inferSelect | null> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(membership.role, "client:view");

  const [row] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId)))
    .limit(1);

  return row ?? null;
}

export async function createClient(
  actorId: string,
  input: CreateClientInput,
): Promise<typeof clients.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "client:manage",
    "Only Owners, Admins, and Managers can create clients.",
  );

  const [existing] = await db
    .select({ id: clients.id })
    .from(clients)
    .where(and(eq(clients.organizationId, input.organizationId), eq(clients.code, input.code)))
    .limit(1);

  if (existing) {
    throw new AppError(
      "CONFLICT",
      `Client code "${input.code}" is already used in this workspace.`,
    );
  }

  try {
    return await db.transaction(async (tx) => {
      const clientId = createId("cli");
      const [created] = await tx
        .insert(clients)
        .values({
          id: clientId,
          organizationId: input.organizationId,
          name: input.name,
          code: input.code,
          industry: input.industry || null,
          website: input.website || null,
          primaryContactName: input.primaryContactName || null,
          primaryContactEmail: input.primaryContactEmail || null,
          primaryContactPhone: input.primaryContactPhone || null,
          billingEmail: input.billingEmail || null,
          currency: input.currency || null,
          status: input.status,
          pipelineStage: input.pipelineStage ?? (input.status === "lead" ? "lead" : "won"),
          dealValueCents: input.dealValueCents ?? null,
          notes: input.notes || null,
          createdById: actorId,
        })
        .returning();

      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "client",
          entityId: clientId,
          action: "client.created",
          summary: `Added client "${created.name}" (${created.code})`,
          metadata: { code: created.code, status: created.status },
        },
        tx,
      );

      return created;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new AppError(
        "CONFLICT",
        `Client code "${input.code}" is already used in this workspace.`,
      );
    }
    throw error;
  }
}

export async function updateClient(
  actorId: string,
  input: UpdateClientInput,
): Promise<typeof clients.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "client:manage",
    "Only Owners, Admins, and Managers can update clients.",
  );

  const [current] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, input.clientId), eq(clients.organizationId, input.organizationId)))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Client not found.");
  }

  if (current.code !== input.code) {
    const [conflict] = await db
      .select({ id: clients.id })
      .from(clients)
      .where(
        and(
          eq(clients.organizationId, input.organizationId),
          eq(clients.code, input.code),
          ne(clients.id, current.id),
        ),
      )
      .limit(1);

    if (conflict) {
      throw new AppError(
        "CONFLICT",
        `Client code "${input.code}" is already used in this workspace.`,
      );
    }
  }

  try {
    return await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(clients)
        .set({
          name: input.name,
          code: input.code,
          industry: input.industry || null,
          website: input.website || null,
          primaryContactName: input.primaryContactName || null,
          primaryContactEmail: input.primaryContactEmail || null,
          primaryContactPhone: input.primaryContactPhone || null,
          billingEmail: input.billingEmail || null,
          currency: input.currency || null,
          status: input.status,
          ...(input.pipelineStage !== undefined ? { pipelineStage: input.pipelineStage } : {}),
          ...(input.dealValueCents !== undefined ? { dealValueCents: input.dealValueCents } : {}),
          notes: input.notes || null,
        })
        .where(and(eq(clients.id, current.id), eq(clients.organizationId, input.organizationId)))
        .returning();

      await recordActivity(
        {
          organizationId: input.organizationId,
          actorId,
          entityType: "client",
          entityId: updated.id,
          action: "client.updated",
          summary: `Updated client "${updated.name}"`,
          metadata: { code: updated.code, status: updated.status },
        },
        tx,
      );

      return updated;
    });
  } catch (error) {
    if (isUniqueError(error)) {
      throw new AppError(
        "CONFLICT",
        `Client code "${input.code}" is already used in this workspace.`,
      );
    }
    throw error;
  }
}

export async function archiveClient(
  actorId: string,
  organizationId: string,
  clientId: string,
): Promise<void> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "client:manage",
    "Only Owners, Admins, and Managers can archive clients.",
  );

  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(clients)
      .set({ status: "archived" })
      .where(and(eq(clients.id, clientId), eq(clients.organizationId, organizationId)))
      .returning();

    if (!updated) {
      throw new AppError("NOT_FOUND", "Client not found.");
    }

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "client",
        entityId: updated.id,
        action: "client.archived",
        summary: `Archived client "${updated.name}"`,
        metadata: { code: updated.code },
      },
      tx,
    );
  });
}

export async function updateClientPipeline(
  actorId: string,
  input: UpdateClientPipelineInput,
): Promise<typeof clients.$inferSelect> {
  const { membership } = await requireWorkspaceContextById(actorId, input.organizationId);
  assertPermission(
    membership.role,
    "client:manage",
    "Only Owners, Admins, and Managers can update client pipeline stages.",
  );

  const [current] = await db
    .select()
    .from(clients)
    .where(and(eq(clients.id, input.clientId), eq(clients.organizationId, input.organizationId)))
    .limit(1);

  if (!current) {
    throw new AppError("NOT_FOUND", "Client not found.");
  }

  const nextStatus: ClientStatus =
    input.pipelineStage === "won" && current.status === "lead" ? "active" : current.status;

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(clients)
      .set({
        pipelineStage: input.pipelineStage,
        status: nextStatus,
        ...(input.dealValueCents !== undefined ? { dealValueCents: input.dealValueCents } : {}),
      })
      .where(and(eq(clients.id, current.id), eq(clients.organizationId, input.organizationId)))
      .returning();

    await recordActivity(
      {
        organizationId: input.organizationId,
        actorId,
        entityType: "client",
        entityId: updated.id,
        action: "client.stage_changed",
        summary: `Moved client "${updated.name}" to ${CLIENT_PIPELINE_STAGE_META[input.pipelineStage].label}`,
        metadata: {
          previousStage: current.pipelineStage,
          pipelineStage: input.pipelineStage,
          dealValueCents: updated.dealValueCents,
        },
      },
      tx,
    );

    return updated;
  });
}
