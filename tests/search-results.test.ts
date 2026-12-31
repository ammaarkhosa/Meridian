import assert from "node:assert/strict";
import test from "node:test";

import { isWorkspacePath, readRecents, readSearchResults } from "@/lib/search-results";

const groups = { projects: [], tasks: [], documents: [], clients: [], approvals: [] };
const sample = { id: "pr_1", title: "North", type: "project", href: "/w/home/projects/pr_1" };
const parse = (value: unknown) => readSearchResults(value, "north", "home");

test("search distinguishes empty, malformed and unrelated replies", () => {
  assert.equal(parse({ query: "north", groups })?.results.totalCount, 0);
  for (const raw of [
    null,
    {},
    { query: "north", groups: {} },
    { query: "north", groups: [] },
    { query: "old", groups },
    { query: "north", groups: { ...groups, projects: [null] } },
  ]) {
    assert.equal(parse(raw), null);
  }
});
test("search drops invalid and duplicate rows, normalizes fields and recounts", () => {
  const parsed = parse({
    query: "north",
    totalCount: 95,
    groups: {
      projects: [
        { ...sample, updatedAt: "invalid", status: [], meta: "bad" },
        sample,
        {},
        null,
        { ...sample, id: "pr_2", href: "/w/other/projects/pr_2" },
      ],
      tasks: [sample],
    },
  });
  assert.ok(parsed?.partial);
  assert.equal(parsed.results.totalCount, 1);
  assert.deepEqual(parsed.results.groups.projects[0], {
    ...sample,
    status: "Unknown",
    subtitle: "",
    badge: "",
    meta: [],
    updatedAt: "",
  });
});
test("search accepts valid project, task, client, document and approval links", () => {
  const parsed = parse({
    query: "north",
    groups: {
      projects: [sample],
      tasks: [{ ...sample, type: "task", id: "tsk_1", href: sample.href + "?task=tsk_1" }],
      documents: [{ ...sample, type: "document", href: "/w/home/documents/pr_1" }],
      clients: [{ ...sample, type: "client", href: "/w/home/clients/pr_1" }],
      approvals: [{ ...sample, type: "approval", href: "/w/home/approvals" }],
    },
  });
  assert.equal(parsed?.partial, false);
  assert.equal(parsed?.results.totalCount, 5);
});
test("navigation is restricted to canonical, same-workspace routes", () => {
  for (const value of [
    null,
    15,
    "//example.com",
    "javascript:alert(1)",
    "/w/home/../other",
    "/w/home/%2e%2e/other",
    "/w/home/\\example.com",
    "/w/homes",
    "/w/home?next=//other",
  ]) {
    assert.equal(isWorkspacePath(value, "home"), false);
  }
  assert.ok(isWorkspacePath("/w/home", "home"));
  assert.ok(isWorkspacePath("/w/home/settings/profile", "home"));
  assert.equal(
    parse({
      query: "north",
      groups: { ...groups, projects: [{ ...sample, href: "/w/home/settings" }] },
    }),
    null,
  );
});
test("recent visits respect storage scope and reject invalid data", () => {
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { sessionStorage: { getItem: (key: string) => storage.get(key) } },
  });
  try {
    storage.set(
      "first",
      JSON.stringify([sample, sample, { ...sample, href: "/w/other/projects/p" }]),
    );
    assert.equal(readRecents("first", "home").length, 1);
    assert.deepEqual(readRecents("second", "home"), []);
    for (const bad of [
      "not JSON",
      "{}",
      "[]",
      "[null]",
      JSON.stringify([{ ...sample, href: "javascript:alert(1)" }]),
    ]) {
      storage.set("first", bad);
      assert.deepEqual(readRecents("first", "home"), []);
    }
  } finally {
    Reflect.deleteProperty(globalThis, "window");
  }
});
