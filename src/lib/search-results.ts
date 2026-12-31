import { z } from "zod";

import { routes } from "@/config/site";
import { isInternalPath } from "@/lib/safe-links";
import type { GlobalSearchResponse, SearchEntityType } from "@/server/services/search.service";

const groups = {
  projects: "project",
  tasks: "task",
  clients: "client",
  documents: "document",
  approvals: "approval",
} as const satisfies Record<keyof GlobalSearchResponse["groups"], SearchEntityType>;

const label = z.string().trim().min(1).max(512);
const resultSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
  type: z.enum(["project", "task", "client", "document", "approval"]),
  title: label,
  subtitle: label.catch(""),
  badge: label.catch(""),
  status: z.string().trim().min(1).max(40).catch("Unknown"),
  href: z.string().refine(isInternalPath),
  updatedAt: z.iso.datetime({ offset: true }).catch(""),
  meta: z
    .array(z.object({ label, value: label }))
    .max(12)
    .catch([]),
});

const responseSchema = z.object({
  query: z.string().trim().min(2).max(100),
  groups: z.record(z.string(), z.unknown()),
});

/** Reject paths outside the open workspace and non-canonical URL segments. */
export function isWorkspacePath(value: unknown, slug: string): value is string {
  if (!isInternalPath(value)) return false;
  const base = routes.workspace(slug);
  if (value === base) return true;
  if (!value.startsWith(base + "/")) return false;
  return /^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)?(?:\?task=[a-zA-Z0-9_-]+)?$/.test(
    value.slice(base.length + 1),
  );
}

function isRecordLink({ id, type, href }: z.infer<typeof resultSchema>, slug: string) {
  if (!isWorkspacePath(href, slug)) return false;
  switch (type) {
    case "project":
      return href === routes.workspaceProject(slug, id);
    case "client":
      return href === routes.workspaceClient(slug, id);
    case "document":
      return href === routes.workspaceDocument(slug, id);
    case "approval":
      return href === routes.workspaceApprovals(slug);
    case "task":
      return href.startsWith(routes.workspaceProjects(slug) + "/") && href.endsWith("?task=" + id);
  }
}

// Accept usable rows even when a group is missing, and never treat a damaged
// response as a verified empty result.
export function readSearchResults(data: unknown, query: string, slug: string) {
  const envelope = responseSchema.safeParse(data);
  if (!envelope.success || envelope.data.query !== query) return null;
  const results: GlobalSearchResponse = {
    query,
    totalCount: 0,
    groups: { projects: [], tasks: [], clients: [], documents: [], approvals: [] },
  };
  let partial = false;
  for (const key of Object.keys(groups) as Array<keyof typeof groups>) {
    const rows = envelope.data.groups[key];
    if (!Array.isArray(rows) || rows.length > 10) {
      partial = true;
      continue;
    }
    const ids = new Set<string>();
    for (const raw of rows) {
      const row = resultSchema.safeParse(raw);
      if (
        !row.success ||
        row.data.type !== groups[key] ||
        !isRecordLink(row.data, slug) ||
        ids.has(row.data.id)
      ) {
        partial = true;
        continue;
      }
      ids.add(row.data.id);
      results.groups[key].push(row.data);
      results.totalCount++;
    }
  }
  return partial && !results.totalCount ? null : { results, partial };
}

const recentSchema = resultSchema
  .pick({ id: true, title: true, subtitle: true, href: true, badge: true })
  .extend({
    id: label,
    badge: label.optional().catch(undefined),
  });

export type RecentEntry = z.infer<typeof recentSchema>;

export function readRecents(key: string, slug: string): RecentEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw || raw.length > 32000) return [];
    const parsed = z.array(recentSchema).max(5).safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data.filter(
      (entry, index, rows) =>
        isWorkspacePath(entry.href, slug) && rows.findIndex((r) => r.href === entry.href) === index,
    );
  } catch {
    return [];
  }
}
