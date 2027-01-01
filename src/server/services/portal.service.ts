import "server-only";

import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";

import { db } from "@/db";
import {
  approvals,
  type ApprovalStatus,
  clients,
  documents,
  type DocumentStatus,
  milestones,
  type MilestoneStatus,
  type ProjectHealth,
  projectMembers,
  projects,
  type ProjectStatus,
  tasks,
} from "@/db/schema";

import { requireWorkspaceContextById } from "./organization.service";

export type ClientPortalProject = {
  id: string;
  key: string;
  name: string;
  clientName: string | null;
  status: ProjectStatus;
  health: ProjectHealth;
  targetDate: string | null;
  totalTasks: number;
  doneTasks: number;
  completionPercent: number;
};

export type ClientPortalApproval = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  title: string;
  status: ApprovalStatus;
  dueDate: string | null;
  isAssignedToViewer: boolean;
  createdAt: Date;
};

export type ClientPortalDocument = {
  id: string;
  projectId: string | null;
  projectKey: string | null;
  title: string;
  category: string;
  status: DocumentStatus;
  currentVersionNumber: number;
  updatedAt: Date;
};

export type ClientPortalMilestone = {
  id: string;
  projectId: string;
  projectKey: string;
  projectName: string;
  name: string;
  status: MilestoneStatus;
  dueDate: string | null;
};

export type ClientPortalData = {
  isExternalClient: boolean;
  projects: ClientPortalProject[];
  pendingApprovals: ClientPortalApproval[];
  sharedDocuments: ClientPortalDocument[];
  upcomingMilestones: ClientPortalMilestone[];
};

/**
 * Returns the stakeholder-safe Client Portal delivery view.
 * - For `client` role users: strictly scoped to projects where they are a project member,
 *   plus only `client_shared` documents on those projects.
 * - For internal roles: previews the exact client-facing delivery footprint (`client_shared`
 *   documents, client-associated or active projects, pending approvals, and milestones).
 */
export async function getClientPortalData(
  actorId: string,
  organizationId: string,
): Promise<ClientPortalData> {
  const { membership } = await requireWorkspaceContextById(actorId, organizationId);
  const isExternalClient = membership.role === "client";

  let scopedProjectIds: string[] | null = null;
  if (isExternalClient) {
    const assigned = await db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(eq(projectMembers.organizationId, organizationId), eq(projectMembers.userId, actorId)),
      )
      .limit(200);
    scopedProjectIds = assigned.map((a) => a.projectId);
    if (scopedProjectIds.length === 0) {
      return {
        isExternalClient: true,
        projects: [],
        pendingApprovals: [],
        sharedDocuments: [],
        upcomingMilestones: [],
      };
    }
  }

  const projectFilters = [
    eq(projects.organizationId, organizationId),
    ne(projects.status, "archived"),
    ...(scopedProjectIds ? [inArray(projects.id, scopedProjectIds)] : []),
  ];

  const [projectRows, taskRows, approvalRows, docRows, milestoneRows] = await Promise.all([
    db
      .select({
        project: projects,
        clientName: clients.name,
      })
      .from(projects)
      .leftJoin(clients, eq(projects.clientId, clients.id))
      .where(and(...projectFilters))
      .orderBy(desc(projects.updatedAt))
      .limit(100),
    db
      .select({
        projectId: tasks.projectId,
        status: tasks.status,
      })
      .from(tasks)
      .where(
        and(
          eq(tasks.organizationId, organizationId),
          ...(scopedProjectIds ? [inArray(tasks.projectId, scopedProjectIds)] : []),
        ),
      )
      .limit(3000),
    db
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
        ),
      )
      .orderBy(asc(approvals.dueDate), desc(approvals.createdAt))
      .limit(20),
    db
      .select({
        doc: documents,
        projectKey: projects.key,
      })
      .from(documents)
      .leftJoin(projects, eq(documents.projectId, projects.id))
      .where(
        and(
          eq(documents.organizationId, organizationId),
          eq(documents.visibility, "client_shared"),
          ...(scopedProjectIds ? [inArray(documents.projectId, scopedProjectIds)] : []),
        ),
      )
      .orderBy(desc(documents.updatedAt))
      .limit(25),
    db
      .select({
        milestone: milestones,
        projectKey: projects.key,
        projectName: projects.name,
      })
      .from(milestones)
      .innerJoin(projects, eq(milestones.projectId, projects.id))
      .where(
        and(
          eq(milestones.organizationId, organizationId),
          ne(milestones.status, "completed"),
          ...(scopedProjectIds ? [inArray(milestones.projectId, scopedProjectIds)] : []),
        ),
      )
      .orderBy(asc(milestones.dueDate))
      .limit(15),
  ]);

  const taskStats = new Map<string, { total: number; done: number }>();
  for (const t of taskRows) {
    if (t.status === "canceled") continue;
    const acc = taskStats.get(t.projectId) ?? { total: 0, done: 0 };
    acc.total += 1;
    if (t.status === "done") acc.done += 1;
    taskStats.set(t.projectId, acc);
  }

  return {
    isExternalClient,
    projects: projectRows.map(({ project, clientName }) => {
      const ts = taskStats.get(project.id) ?? { total: 0, done: 0 };
      return {
        id: project.id,
        key: project.key,
        name: project.name,
        clientName,
        status: project.status,
        health: project.health,
        targetDate: project.targetDate,
        totalTasks: ts.total,
        doneTasks: ts.done,
        completionPercent: ts.total > 0 ? Math.round((ts.done / ts.total) * 100) : 0,
      };
    }),
    pendingApprovals: approvalRows.map((r) => ({
      id: r.approval.id,
      projectId: r.approval.projectId,
      projectKey: r.projectKey,
      projectName: r.projectName,
      title: r.approval.title,
      status: r.approval.status,
      dueDate: r.approval.dueDate,
      isAssignedToViewer: r.approval.approverId === actorId,
      createdAt: r.approval.createdAt,
    })),
    sharedDocuments: docRows.map((r) => ({
      id: r.doc.id,
      projectId: r.doc.projectId,
      projectKey: r.projectKey,
      title: r.doc.title,
      category: r.doc.category,
      status: r.doc.status,
      currentVersionNumber: r.doc.currentVersionNumber,
      updatedAt: r.doc.updatedAt,
    })),
    upcomingMilestones: milestoneRows.map((r) => ({
      id: r.milestone.id,
      projectId: r.milestone.projectId,
      projectKey: r.projectKey,
      projectName: r.projectName,
      name: r.milestone.name,
      status: r.milestone.status,
      dueDate: r.milestone.dueDate,
    })),
  };
}
