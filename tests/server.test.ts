import assert from "node:assert/strict";
import test from "node:test";

import { signUpSchema } from "@/lib/validations/auth";
import { createClientSchema } from "@/lib/validations/client";
import {
  calendarDate,
  invitationTokenSchema,
  recordIdSchema,
  websiteSchema,
} from "@/lib/validations/common";
import { createExpenseSchema, createTimeEntrySchema } from "@/lib/validations/finance";
import { createDocumentSchema } from "@/lib/validations/governance";
import { createAutomationRuleSchema } from "@/lib/validations/operations";
import { createTaskSchema } from "@/lib/validations/task";
import { createOrganizationSchema } from "@/lib/validations/workspace";
import { guardAction } from "@/server/lib/action-guard";
import { toActionError } from "@/server/lib/action-result";
import { AppError } from "@/server/lib/errors";
import { createId, createSecureToken } from "@/server/lib/ids";
import { getInsightMetrics } from "@/server/lib/insight-metrics";
import { readJsonBody } from "@/server/lib/json-body";
import { canManageMemberRole, getAssignableRoles, hasPermission } from "@/server/lib/permissions";
import { checkRateLimit } from "@/server/lib/rate-limit";

const headers = { "Content-Type": "application/json; charset=UTF-8" };
const scope = { workspaceSlug: "studio-west" };
const project = { organizationId: "org_1", projectId: "prj_2" };

test("External briefs use only allowlisted aggregate metrics and fail closed on missing projects", () => {
  const workspace = {
    totalTasks: 10,
    overdueTasks: 1,
    completedTasks: 4,
    completedLast30Days: 2,
    completionRatePercent: 40,
    totalMinutes: 120,
    billableMinutes: 60,
    billableUtilizationPercent: 50,
    portfolioBurnPercent: 45,
    atRiskProjectsCount: 1,
    pendingApprovalsCount: 1,
    approvedApprovalsCount: 0,
    avgApprovalTurnaroundHours: null,
  };
  const focused = {
    totalTasks: 4,
    doneTasks: 2,
    overdueTasks: 0,
    completionPercent: 50,
    loggedMinutes: 30,
    billableMinutes: 10,
    burnPercent: null,
  };
  const source = {
    workspaceName: "Private",
    kpis: { ...workspace, billableValueCents: 500, newSensitiveField: "Confidential" },
    projects: [
      {
        ...focused,
        projectId: "secret",
        projectName: "Draft",
        clientName: "Client",
        spendCents: 200,
      },
    ],
    teamWorkload: [{ userId: "u_1", name: "Example" }],
  };
  assert.deepEqual(getInsightMetrics(source, null), { scope: "workspace", metrics: workspace });
  assert.deepEqual(getInsightMetrics(source, "secret"), { scope: "project", metrics: focused });
  assert.equal(getInsightMetrics(source, "missing"), null);
  source.kpis.totalTasks = Number.NaN;
  assert.equal(getInsightMetrics(source, null), null);
});

test("JSON reader bounds bytes before trusting data or declared size", async () => {
  const bytes = new TextEncoder().encode('{"name":"Québec"}');
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, 12));
      controller.enqueue(bytes.slice(12));
      controller.close();
    },
  });
  const parsed = await readJsonBody(new Response(body, { headers }), bytes.byteLength);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.value, { name: "Québec" });
  const failures = [
    [new Response("{}", { headers: { ...headers, "content-length": "500" } }), 413],
    [new Response(bytes, { headers: { ...headers, "content-length": "1" } }), 413],
    [new Response("{", { headers }), 400],
    [new Response(new Uint8Array([0xff]), { headers }), 400],
    [new Response(null, { headers }), 400],
    [new Response("{}"), 415],
    [
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new Error("offline"));
          },
        }),
        { headers },
      ),
      400,
    ],
  ] as const;
  for (const [response, expectedStatus] of failures) {
    const result = await readJsonBody(response, bytes.byteLength - 1);
    assert.equal(result.ok, false);
    assert.equal(result.status, expectedStatus);
  }
});

test("IDs match generated keys and only accept a single URL segment", () => {
  assert.ok(recordIdSchema.safeParse(createId("prj")).success);
  assert.ok(invitationTokenSchema.safeParse(createSecureToken()).success);
  for (const bad of ["", "../org", "a/b", " a", "a\0", "z".repeat(129), null, [], {}]) {
    assert.equal(recordIdSchema.safeParse(bad).success, false);
    assert.equal(invitationTokenSchema.safeParse(bad).success, false);
  }
});

test("Website values accept HTTP(S), reject credentials and malformed protocols", () => {
  assert.equal(
    websiteSchema.parse(" https://example.org/docs?q=a%20b "),
    "https://example.org/docs?q=a%20b",
  );
  for (const bad of [
    "javascript:void(0)",
    "//example.org",
    "https://name:pass@example.org",
    "https://bad\\site",
    "https://bad\nsite",
    "https://[bad",
    null,
  ]) {
    assert.equal(websiteSchema.safeParse(bad).success, false);
  }
});

test("A real calendar day and consistent delivery dates are required", () => {
  assert.ok(calendarDate.safeParse("2024-02-29").success);
  for (const date of ["2025-02-29", "2024-04-31", "0000-01-01", "01-02-2021", ""]) {
    assert.equal(calendarDate.safeParse(date).success, false);
  }
  const task = { ...project, title: "Launch", startDate: "2026-05-03", dueDate: "2026-05-02" };
  assert.equal(createTaskSchema.safeParse(task).success, false);
  assert.ok(createTaskSchema.safeParse({ ...task, dueDate: "" }).success);
});

test("Forms reject missing fields, embedded NUL and unexpected types without changing plain text", () => {
  const signup = signUpSchema.parse({
    name: "  Jo Lee  ",
    email: " USER@Example.org ",
    password: "   secret1234  ",
    role: "owner",
  });
  assert.deepEqual(signup, {
    name: "Jo Lee",
    email: "user@example.org",
    password: "   secret1234  ",
  });
  const doc = { organizationId: "org_1", title: "User guide", content: "<em>literal text</em>\n" };
  assert.equal(createDocumentSchema.parse(doc).content, doc.content);
  assert.equal(createDocumentSchema.safeParse({ ...doc, content: "abc\0" }).success, false);
  assert.equal(
    createClientSchema.safeParse({ name: "  ", code: "XY", organizationId: "org_1" }).success,
    false,
  );
  for (const schema of [
    createOrganizationSchema,
    createExpenseSchema,
    createClientSchema,
    createTaskSchema,
    createAutomationRuleSchema,
    createDocumentSchema,
  ]) {
    for (const input of [null, false, 5, [], {}, "abc"])
      assert.equal(schema.safeParse(input).success, false);
  }
});

test("Financial forms reject amounts or minutes outside storage and business limits", () => {
  const expense = { ...project, expenseDate: "2025-01-14", description: "Hosting" };
  assert.ok(createExpenseSchema.safeParse({ ...expense, amountCents: 500 }).success);
  for (const bad of [-1, 0, 1.1, "150", Number.NaN, Infinity, 1_000_000_001]) {
    assert.equal(createExpenseSchema.safeParse({ ...expense, amountCents: bad }).success, false);
  }
  const entry = { ...project, entryDate: "2025-01-14", description: "Discovery" };
  assert.ok(createTimeEntrySchema.safeParse({ ...entry, durationMinutes: 1440 }).success);
  assert.equal(createTimeEntrySchema.safeParse({ ...entry, durationMinutes: 1441 }).success, false);
});

test("Per-user guard rejects repeated creation without blocking board changes", () => {
  guardAction("test-a", "createTask", project, scope);
  assert.throws(() => guardAction("test-a", "createTask", project, scope), { code: "CONFLICT" });
  guardAction("test-b", "createTask", project, scope);
  guardAction("test-a", "createTask", { ...project, title: "Another task" }, scope);
  guardAction("test-a", "moveTask", project, scope);
  guardAction("test-a", "moveTask", project, scope);
  for (const workspaceSlug of ["", "../x", "bad slug", "admin", "UpperCase"]) {
    assert.throws(() => guardAction("test-a", "moveTask", project, { workspaceSlug }), {
      code: "VALIDATION",
    });
  }
});

test("Rate windows release their own requests and remain separate by route and user", (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: 1000000 });
  const params = { bucket: "test", identifier: "a", limit: 1, windowMs: 1500 };
  assert.ok(checkRateLimit(params).ok);
  assert.equal(checkRateLimit(params).retryAfterSec, 2);
  assert.ok(checkRateLimit({ ...params, identifier: "b" }).ok);
  assert.ok(checkRateLimit({ ...params, bucket: "other" }).ok);
  context.mock.timers.tick(1500);
  assert.ok(checkRateLimit(params).ok);
});

test("Client visibility and workspace ownership stay role-bound", () => {
  for (const permission of [
    "activity:view",
    "report:view",
    "client:view",
    "member:view",
    "budget:view",
    "project:manage",
    "task:edit",
  ] as const) {
    assert.equal(hasPermission("client", permission), false);
  }
  assert.ok(hasPermission("client", "project:view"));
  assert.ok(hasPermission("manager", "report:view"));
  assert.deepEqual(getAssignableRoles("manager"), ["member", "client"]);
  assert.equal(canManageMemberRole("admin", "member", "owner"), false);
  assert.equal(canManageMemberRole("owner", "member", "owner"), true);
});

test("User-facing errors preserve actionable domain and field messages", () => {
  const denied = toActionError(new AppError("FORBIDDEN", "Access denied"));
  assert.deepEqual(denied, { ok: false, error: { code: "FORBIDDEN", message: "Access denied" } });
  const result = createTaskSchema.safeParse({ ...project, title: "  " });
  assert.equal(result.success, false);
  const invalid = toActionError(result.error);
  assert.equal(invalid.ok, false);
  assert.ok(invalid.error.fieldErrors?.title?.length);
});
