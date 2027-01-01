import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { cache } from "react";

import { type Database, db, type Transaction } from "@/db";
import { notifications, type NotificationType, user } from "@/db/schema";
import { createId } from "@/server/lib/ids";

export type NotificationListItem = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  href: string | null;
  readAt: Date | null;
  createdAt: Date;
  actorName: string | null;
};

export type CreateNotificationInput = {
  organizationId: string;
  userId: string;
  actorId: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  href?: string | null;
};

/**
 * Dispatches an in-app notification. Skips self-notifications automatically.
 * Pass a `Transaction` to commit atomically with the triggering mutation.
 */
export async function createNotification(
  input: CreateNotificationInput,
  executor: Database | Transaction = db,
): Promise<void> {
  if (input.actorId && input.actorId === input.userId) {
    return;
  }

  await executor.insert(notifications).values({
    id: createId("ntf"),
    organizationId: input.organizationId,
    userId: input.userId,
    actorId: input.actorId,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    href: input.href ?? null,
  });
}

export const listUserNotifications = cache(
  async (
    userId: string,
    organizationId: string,
    limit = 20,
  ): Promise<{ items: NotificationListItem[]; unreadCount: number }> => {
    const [rows, [countRow]] = await Promise.all([
      db
        .select({
          notification: notifications,
          actorName: user.name,
        })
        .from(notifications)
        .leftJoin(user, eq(notifications.actorId, user.id))
        .where(
          and(eq(notifications.userId, userId), eq(notifications.organizationId, organizationId)),
        )
        .orderBy(desc(notifications.createdAt))
        .limit(Math.min(Math.max(limit, 1), 100)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.organizationId, organizationId),
            isNull(notifications.readAt),
          ),
        ),
    ]);

    return {
      unreadCount: countRow?.count ?? 0,
      items: rows.map((r) => ({
        id: r.notification.id,
        type: r.notification.type,
        title: r.notification.title,
        body: r.notification.body,
        href: r.notification.href,
        readAt: r.notification.readAt,
        createdAt: r.notification.createdAt,
        actorName: r.actorName,
      })),
    };
  },
);

export async function markNotificationRead(
  userId: string,
  organizationId: string,
  notificationId: string,
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        eq(notifications.organizationId, organizationId),
      ),
    );
}

export async function markAllNotificationsRead(
  userId: string,
  organizationId: string,
): Promise<void> {
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.userId, userId),
        eq(notifications.organizationId, organizationId),
        isNull(notifications.readAt),
      ),
    );
}
