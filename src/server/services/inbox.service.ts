import "server-only";

import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  approvals,
  projectMembers,
  projects,
  type TaskPriority,
  tasks,
  type TaskStatus,
} from "@/db/schema";
import { hasPermission } from "@/server/lib/permissions";

import { listUserNotifications, type NotificationListItem } from "./notification.service";
import { requireWorkspaceContextById } from "./organization.service";

export type InboxApprovalItem = {
  id: string;
  title: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  dueDate: string | null;
  assignedToMe: boolean;
  createdAt: Date;
};

export type InboxTaskItem = {
  id: string;
  key: string;
  title: string;
  projectId: string;
  projectName: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  isOverdue: boolean;
};

export type UnifiedInboxData = {
  unreadNotificationsCount: number;
  notifications: NotificationListItem[];
  pendingApprovals: InboxApprovalItem[];
  attentionTasks: InboxTaskItem[];
};

export async function getUnifiedInboxData(
  actorId: string,
  organizationId: string,
): Promise<UnifiedInboxData> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  const canDecideGlobally = hasPermission(membership.role, "approval:decide");

  let scopedProjectIds: string[] | null = null;
  if (membership.role === "client") {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    scopedProjectIds = assigned.map((a) => a.projectId);
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  const [notificationRes, approvalRows, taskRows] = await Promise.all([
    listUserNotifications(actorId, organizationId, 40),
    scopedProjectIds && scopedProjectIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            approval: approvals,
            projectKey: projects.key,
            projectName: projects.name,
          })
          .from(approvals)
          .innerJoin(projects, eq(approvals.projectId, projects.id))
          .where(
            and(
              eq(approvals.organizationId, organizationId),
              eq(approvals.status, "pending"),
              ...(scopedProjectIds ? [inArray(approvals.projectId, scopedProjectIds)] : []),
              ...(canDecideGlobally ? [] : [eq(approvals.approverId, actorId)]),
            ),
          )
          .orderBy(asc(approvals.dueDate), desc(approvals.createdAt))
          .limit(30),
    db
      .select({
        task: tasks,
        projectKey: projects.key,
        projectName: projects.name,
      })
      .from(tasks)
      .innerJoin(projects, eq(tasks.projectId, projects.id))
      .where(
        and(
          eq(tasks.organizationId, organizationId),
          eq(tasks.assigneeId, actorId),
          ne(tasks.status, "done"),
          ne(tasks.status, "canceled"),
        ),
      )
      .orderBy(asc(tasks.dueDate), desc(tasks.updatedAt))
      .limit(30),
  ]);

  const attentionTasks: InboxTaskItem[] = taskRows
    .map((r) => ({
      id: r.task.id,
      key: `${r.projectKey}-${r.task.number}`,
      title: r.task.title,
      projectId: r.task.projectId,
      projectName: r.projectName,
      status: r.task.status,
      priority: r.task.priority,
      dueDate: r.task.dueDate,
      isOverdue: Boolean(r.task.dueDate && r.task.dueDate < todayIso),
    }))
    .sort((a, b) => {
      if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
      const rank: Record<TaskPriority, number> = {
        urgent: 4,
        high: 3,
        medium: 2,
        low: 1,
        none: 0,
      };
      return rank[b.priority] - rank[a.priority];
    });

  return {
    unreadNotificationsCount: notificationRes.unreadCount,
    notifications: notificationRes.items,
    pendingApprovals: approvalRows.map((r) => ({
      id: r.approval.id,
      title: r.approval.title,
      projectId: r.approval.projectId,
      projectKey: r.projectKey,
      projectName: r.projectName,
      dueDate: r.approval.dueDate,
      assignedToMe: r.approval.approverId === actorId,
      createdAt: r.approval.createdAt,
    })),
    attentionTasks,
  };
}
