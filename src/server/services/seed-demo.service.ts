import "server-only";

import { eq } from "drizzle-orm";

import { routes } from "@/config/site";
import { db } from "@/db";
import {
  aiInsights,
  approvals,
  automationRules,
  clients,
  documents,
  documentVersions,
  expenses,
  milestones,
  notifications,
  projectMembers,
  projects,
  taskComments,
  taskDependencies,
  tasks,
  timeEntries,
} from "@/db/schema";
import { AppError } from "@/server/lib/errors";
import { createId } from "@/server/lib/ids";
import { assertPermission } from "@/server/lib/permissions";

import { recordActivity } from "./activity.service";
import { requireWorkspaceContextById } from "./organization.service";

function offsetIsoDate(daysFromToday: number): string {
  const d = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

/**
 * Populates a fresh workspace with realistic consultancy operations data across
 * all 6 modules (CRM pipeline, projects, milestones, Gantt dependencies, comments,
 * time/expenses, versioned docs, approvals, automations, and an executive brief).
 */
export async function seedDemoWorkspaceData(
  actorId: string,
  organizationId: string,
): Promise<{ projectsCreated: number; tasksCreated: number; clientsCreated: number }> {
  const { organization, membership } = await requireWorkspaceContextById(actorId, organizationId);
  assertPermission(
    membership.role,
    "project:create",
    "Only Owners, Admins, and Managers can load sample workspace data.",
  );

  const [existingProj] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.organizationId, organizationId))
    .limit(1);

  if (existingProj) {
    throw new AppError(
      "CONFLICT",
      "This workspace already contains projects. Sample data can only be loaded into an empty workspace.",
    );
  }

  return db.transaction(async (tx) => {
    const currency = organization.currency || "USD";

    // 1. Clients across CRM pipeline stages
    const cNorthstar = createId("cli");
    const cAurora = createId("cli");
    const cKestrel = createId("cli");
    const cVertex = createId("cli");

    await tx.insert(clients).values([
      {
        id: cNorthstar,
        organizationId,
        name: "Northstar Energy",
        code: "NTH",
        industry: "Energy & Climate",
        website: "https://northstar.example",
        primaryContactName: "Claire Vance",
        primaryContactEmail: "claire.vance@northstar.example",
        billingEmail: "ap@northstar.example",
        currency,
        status: "active",
        pipelineStage: "won",
        dealValueCents: 12000000,
        notes: "Retainer + cloud modernization engagement.",
        createdById: actorId,
      },
      {
        id: cAurora,
        organizationId,
        name: "Aurora Systems",
        code: "AUR",
        industry: "Enterprise Software",
        primaryContactName: "Marcus Hale",
        primaryContactEmail: "mhale@aurora.example",
        currency,
        status: "active",
        pipelineStage: "proposal",
        dealValueCents: 6200000,
        notes: "Design system & client portal phase 2 proposal under review.",
        createdById: actorId,
      },
      {
        id: cKestrel,
        organizationId,
        name: "Kestrel Biosciences",
        code: "KST",
        industry: "Healthcare",
        primaryContactName: "Dr. Lin Wei",
        primaryContactEmail: "lwei@kestrel.example",
        currency,
        status: "lead",
        pipelineStage: "negotiation",
        dealValueCents: 9400000,
        notes: "Final MSA redlines in legal review.",
        createdById: actorId,
      },
      {
        id: cVertex,
        organizationId,
        name: "Vertex Robotics",
        code: "VTX",
        industry: "Manufacturing",
        primaryContactName: "Elena Rostova",
        primaryContactEmail: "elena@vertex.example",
        currency,
        status: "lead",
        pipelineStage: "qualified",
        dealValueCents: 3800000,
        notes: "Discovery workshop scheduled next Tuesday.",
        createdById: actorId,
      },
    ]);

    // 2. Active Projects
    const pCloud = createId("prj");
    const pPortal = createId("prj");
    const pOps = createId("prj");

    await tx.insert(projects).values([
      {
        id: pCloud,
        organizationId,
        clientId: cNorthstar,
        name: "Northstar Cloud Modernization",
        key: "NCM",
        description:
          "Migrate legacy billing services to Neon PostgreSQL with zero-downtime cutover and automated compliance reporting.",
        status: "active",
        health: "on_track",
        priority: "high",
        billingModel: "fixed_fee",
        budgetCents: 8500000,
        hourlyRateCents: 22500,
        currency,
        startDate: offsetIsoDate(-20),
        targetDate: offsetIsoDate(40),
        leadId: actorId,
        createdById: actorId,
      },
      {
        id: pPortal,
        organizationId,
        clientId: cAurora,
        name: "Aurora Client Portal & Design System",
        key: "ACP",
        description:
          "Deliver unified stakeholder portal, design token library, and versioned technical documentation workflow.",
        status: "active",
        health: "at_risk",
        priority: "urgent",
        billingModel: "time_and_materials",
        budgetCents: 4500000,
        hourlyRateCents: 19500,
        currency,
        startDate: offsetIsoDate(-14),
        targetDate: offsetIsoDate(21),
        leadId: actorId,
        createdById: actorId,
      },
      {
        id: pOps,
        organizationId,
        clientId: null,
        name: "Q1 Operations & Delivery Playbook",
        key: "OPS",
        description:
          "Standardize QA automation, client onboarding templates, and monthly margin reviews.",
        status: "planning",
        health: "on_track",
        priority: "medium",
        billingModel: "non_billable",
        currency,
        startDate: offsetIsoDate(-5),
        targetDate: offsetIsoDate(55),
        leadId: actorId,
        createdById: actorId,
      },
    ]);

    await tx.insert(projectMembers).values([
      {
        id: createId("pmm"),
        organizationId,
        projectId: pCloud,
        userId: actorId,
        role: "lead",
        allocationPercent: 60,
      },
      {
        id: createId("pmm"),
        organizationId,
        projectId: pPortal,
        userId: actorId,
        role: "lead",
        allocationPercent: 40,
      },
      {
        id: createId("pmm"),
        organizationId,
        projectId: pOps,
        userId: actorId,
        role: "lead",
        allocationPercent: 15,
      },
    ]);

    // 3. Milestones
    const m1 = createId("mls");
    const m2 = createId("mls");
    const m3 = createId("mls");
    await tx.insert(milestones).values([
      {
        id: m1,
        organizationId,
        projectId: pCloud,
        name: "Phase 1: Schema & Auth Baseline",
        description: "Finalize relational schema, RBAC policies, and pooled connections.",
        status: "completed",
        startDate: offsetIsoDate(-20),
        dueDate: offsetIsoDate(-4),
        completedAt: new Date(Date.now() - 4 * 86400000),
        position: 0,
        createdById: actorId,
      },
      {
        id: m2,
        organizationId,
        projectId: pCloud,
        name: "Phase 2: Production Cutover & Sign-off",
        description: "Zero-downtime data migration, load verification, and client acceptance.",
        status: "in_progress",
        startDate: offsetIsoDate(-3),
        dueDate: offsetIsoDate(25),
        position: 1,
        createdById: actorId,
      },
      {
        id: m3,
        organizationId,
        projectId: pPortal,
        name: "Stakeholder Portal Beta Launch",
        description: "Deploy external client views, document sharing, and approval flows.",
        status: "in_progress",
        startDate: offsetIsoDate(-10),
        dueDate: offsetIsoDate(14),
        position: 0,
        createdById: actorId,
      },
    ]);

    // 4. Dated tasks + dependencies + subtasks
    const t1 = createId("tsk");
    const t2 = createId("tsk");
    const t3 = createId("tsk");
    const t4 = createId("tsk");
    const t5 = createId("tsk");
    const t6 = createId("tsk");
    const t7 = createId("tsk");

    const doneAt3 = new Date(Date.now() - 3 * 86400000);
    const doneAt1 = new Date(Date.now() - 1 * 86400000);

    await tx.insert(tasks).values([
      {
        id: t1,
        organizationId,
        projectId: pCloud,
        milestoneId: m1,
        number: 1,
        title: "Provision Neon pooled database & migration pipeline",
        status: "done",
        priority: "high",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(-18),
        dueDate: offsetIsoDate(-8),
        estimatedMinutes: 360,
        position: 0,
        completedAt: doneAt3,
      },
      {
        id: t2,
        organizationId,
        projectId: pCloud,
        milestoneId: m2,
        number: 2,
        title: "Build automated dual-write cutover script",
        description: "Verify row parity across billing ledger tables before switching DNS.",
        status: "in_progress",
        priority: "urgent",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(-5),
        dueDate: offsetIsoDate(6),
        estimatedMinutes: 480,
        position: 0,
      },
      {
        id: t3,
        organizationId,
        projectId: pCloud,
        milestoneId: m2,
        number: 3,
        title: "Run client acceptance & security header verification",
        status: "todo",
        priority: "high",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(7),
        dueDate: offsetIsoDate(18),
        estimatedMinutes: 240,
        position: 0,
      },
      {
        id: t4,
        organizationId,
        projectId: pCloud,
        milestoneId: m2,
        number: 4,
        title: "Finalize disaster recovery & PITR runbook",
        status: "in_review",
        priority: "medium",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(-4),
        dueDate: offsetIsoDate(4),
        estimatedMinutes: 180,
        position: 0,
      },
      {
        id: t5,
        organizationId,
        projectId: pPortal,
        milestoneId: m3,
        number: 1,
        title: "Publish design tokens & typography guidelines",
        status: "done",
        priority: "medium",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(-12),
        dueDate: offsetIsoDate(-3),
        estimatedMinutes: 240,
        position: 0,
        completedAt: doneAt1,
      },
      {
        id: t6,
        organizationId,
        projectId: pPortal,
        milestoneId: m3,
        number: 2,
        title: "Audit external client RBAC visibility across documents",
        status: "in_review",
        priority: "urgent",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(-6),
        dueDate: offsetIsoDate(-1), // 1 realistic overdue task for analytics/inbox
        estimatedMinutes: 180,
        position: 0,
      },
      {
        id: t7,
        organizationId,
        projectId: pOps,
        number: 1,
        title: "Draft Q1 consultancy utilization targets",
        status: "backlog",
        priority: "low",
        assigneeId: actorId,
        reporterId: actorId,
        startDate: offsetIsoDate(2),
        dueDate: offsetIsoDate(20),
        estimatedMinutes: 120,
        position: 0,
      },
    ]);

    // Dependency link so Gantt arrows & Blocked badge activate cleanly
    await tx.insert(taskDependencies).values({
      id: createId("dep"),
      organizationId,
      projectId: pCloud,
      taskId: t3,
      dependsOnTaskId: t2,
      createdById: actorId,
    });

    // Threaded task comments (internal note + client-shared reply)
    await tx.insert(taskComments).values([
      {
        id: createId("cmt"),
        organizationId,
        projectId: pCloud,
        taskId: t2,
        authorId: actorId,
        body: "Internal note: keep 15% buffer on the cutover window in case legacy export runs slow.",
        visibility: "internal",
      },
      {
        id: createId("cmt"),
        organizationId,
        projectId: pCloud,
        taskId: t2,
        authorId: actorId,
        body: "Staging dry-run completed with 100% row parity. Sharing cutover checklist for client review.",
        visibility: "client_shared",
      },
    ]);

    // 5. Time entries & expenses (lights up utilization + budget burn)
    await tx.insert(timeEntries).values([
      {
        id: createId("tim"),
        organizationId,
        projectId: pCloud,
        taskId: t1,
        userId: actorId,
        entryDate: offsetIsoDate(-6),
        durationMinutes: 360,
        description: "Neon schema design & pooled driver setup",
        billable: true,
        hourlyRateCents: 22500,
        status: "approved",
        approvedById: actorId,
        approvedAt: doneAt3,
      },
      {
        id: createId("tim"),
        organizationId,
        projectId: pCloud,
        taskId: t2,
        userId: actorId,
        entryDate: offsetIsoDate(-2),
        durationMinutes: 420,
        description: "Cutover verification harness & load benchmark",
        billable: true,
        hourlyRateCents: 22500,
        status: "submitted",
      },
      {
        id: createId("tim"),
        organizationId,
        projectId: pPortal,
        taskId: t5,
        userId: actorId,
        entryDate: offsetIsoDate(-4),
        durationMinutes: 300,
        description: "Portal component system & accessibility QA",
        billable: true,
        hourlyRateCents: 19500,
        status: "approved",
        approvedById: actorId,
        approvedAt: doneAt1,
      },
      {
        id: createId("tim"),
        organizationId,
        projectId: pOps,
        taskId: t7,
        userId: actorId,
        entryDate: offsetIsoDate(-1),
        durationMinutes: 120,
        description: "Internal weekly delivery capacity sync",
        billable: false,
        hourlyRateCents: 0,
        status: "approved",
        approvedById: actorId,
        approvedAt: new Date(),
      },
    ]);

    await tx.insert(expenses).values([
      {
        id: createId("exp"),
        organizationId,
        projectId: pCloud,
        userId: actorId,
        expenseDate: offsetIsoDate(-5),
        category: "hosting",
        vendor: "Neon & Vercel Cloud",
        description: "Dedicated staging cluster compute for cutover rehearsals",
        amountCents: 145000,
        currency,
        billable: true,
        status: "approved",
        approvedById: actorId,
        approvedAt: doneAt3,
      },
      {
        id: createId("exp"),
        organizationId,
        projectId: pPortal,
        userId: actorId,
        expenseDate: offsetIsoDate(-2),
        category: "software",
        vendor: "Security Audit Suite",
        description: "Automated accessibility & penetration testing scan",
        amountCents: 89000,
        currency,
        billable: true,
        status: "submitted",
      },
    ]);

    // 6. Versioned documents + approvals
    const dSow = createId("doc");
    const dArch = createId("doc");

    await tx.insert(documents).values([
      {
        id: dSow,
        organizationId,
        projectId: pCloud,
        title: "Master Statement of Work — Cloud Modernization",
        category: "Contract",
        status: "in_review",
        visibility: "client_shared",
        currentVersionNumber: 2,
        content:
          "# Statement of Work (v2)\n\n## Scope\n1. Database migration to Neon Serverless PostgreSQL.\n2. Role-based access control & audit logging.\n3. Zero-downtime production cutover and handover.\n\n## Acceptance\nAll acceptance benchmarks must pass with <150ms p95 API latency.",
        createdById: actorId,
        updatedById: actorId,
      },
      {
        id: dArch,
        organizationId,
        projectId: pPortal,
        title: "Internal Margin & Delivery Risk Notes",
        category: "Operations",
        status: "draft",
        visibility: "internal",
        currentVersionNumber: 1,
        content:
          "# Internal Notes\n\nKeep Aurora phase 2 burn under 85% before triggering change-order review.",
        createdById: actorId,
        updatedById: actorId,
      },
    ]);

    await tx.insert(documentVersions).values([
      {
        id: createId("ver"),
        organizationId,
        documentId: dSow,
        versionNumber: 1,
        title: "Master Statement of Work — Cloud Modernization",
        content: "# Statement of Work (v1)\n\nInitial discovery and migration scope.",
        changeSummary: "Initial draft",
        createdById: actorId,
      },
      {
        id: createId("ver"),
        organizationId,
        documentId: dSow,
        versionNumber: 2,
        title: "Master Statement of Work — Cloud Modernization",
        content:
          "# Statement of Work (v2)\n\n## Scope\n1. Database migration to Neon Serverless PostgreSQL.\n2. Role-based access control & audit logging.\n3. Zero-downtime production cutover and handover.\n\n## Acceptance\nAll acceptance benchmarks must pass with <150ms p95 API latency.",
        changeSummary: "Added latency SLA and cutover acceptance criteria",
        createdById: actorId,
      },
      {
        id: createId("ver"),
        organizationId,
        documentId: dArch,
        versionNumber: 1,
        title: "Internal Margin & Delivery Risk Notes",
        content:
          "# Internal Notes\n\nKeep Aurora phase 2 burn under 85% before triggering change-order review.",
        changeSummary: "Initial version",
        createdById: actorId,
      },
    ]);

    await tx.insert(approvals).values([
      {
        id: createId("apr"),
        organizationId,
        projectId: pCloud,
        documentId: dSow,
        entityType: "document",
        title: "Sign off Master Statement of Work (v2)",
        description: "Review updated cutover acceptance benchmarks and SLA before Phase 2 launch.",
        status: "pending",
        requestedById: actorId,
        approverId: actorId,
        dueDate: offsetIsoDate(5),
      },
      {
        id: createId("apr"),
        organizationId,
        projectId: pCloud,
        milestoneId: m1,
        entityType: "milestone",
        title: "Approve Phase 1 Schema & Auth Baseline",
        status: "approved",
        requestedById: actorId,
        approverId: actorId,
        decidedById: actorId,
        decisionNote: "Schema checks and RBAC verification passed cleanly.",
        decidedAt: doneAt3,
      },
    ]);

    // 7. Workflow automation rule + welcome notification + initial executive brief
    await tx.insert(automationRules).values({
      id: createId("aut"),
      organizationId,
      projectId: null,
      name: "Notify lead when task enters review",
      description: "Alerts the project lead automatically whenever any task moves to In Review.",
      enabled: true,
      triggerType: "task_status_changed",
      triggerConfig: { toStatus: "in_review" },
      actionType: "notify_user",
      actionConfig: { message: "A deliverable has moved to In Review and needs attention." },
      createdById: actorId,
    });

    await tx.insert(notifications).values({
      id: createId("ntf"),
      organizationId,
      userId: actorId,
      actorId: null,
      type: "approval_requested",
      title: "Approval requested: Sign off Master Statement of Work (v2)",
      body: "NCM · Northstar Cloud Modernization",
      href: routes.workspaceApprovals(organization.slug),
    });

    await tx.insert(aiInsights).values({
      id: createId("ins"),
      organizationId,
      projectId: null,
      scope: "workspace",
      provider: "heuristic",
      model: "meridian-analytics-v1",
      headline: `${organization.name}: 1 project needing attention · 29% delivery completion`,
      summary:
        "Sample portfolio loaded with 3 active engagements, $314k CRM pipeline across 4 stages, 90% billable utilization, and 1 pending SOW sign-off.",
      highlights: [
        "90% billable utilization across 20h logged in active engagements.",
        "Phase 1 Schema & Auth Baseline approved on schedule.",
        "Northstar Energy closed-won at $120,000; Kestrel Bio in final negotiation.",
      ],
      risks: [
        "ACP-2 (Audit external client RBAC visibility) is 1 day past due.",
        "1 pending document approval awaiting sign-off on NCM.",
      ],
      recommendations: [
        "Complete review on ACP-2 to bring Aurora Client Portal back to On Track.",
        "Finalize Master Statement of Work (v2) sign-off in Approvals.",
      ],
      createdById: actorId,
    });

    await recordActivity(
      {
        organizationId,
        actorId,
        entityType: "organization",
        entityId: organizationId,
        action: "workspace.demo_seeded",
        summary:
          "Loaded sample agency dataset across projects, CRM, tasks, time, docs, and approvals",
      },
      tx,
    );

    return { projectsCreated: 3, tasksCreated: 7, clientsCreated: 4 };
  });
}
