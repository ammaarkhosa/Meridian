import "server-only";

import { createHash } from "node:crypto";

import { workspaceSlugSchema } from "@/lib/validations/workspace";

import { AppError } from "./errors";
import { checkRateLimit } from "./rate-limit";

/**
 * Per-process burst protection. Pass only parsed fields. Store a digest,
 * never the text of a comment, document, invitation, or financial entry.
 * Authorization remains in the domain services.
 */
export function guardAction(
  actorId: string,
  action: string,
  fields: object,
  scope?: { workspaceSlug: string },
) {
  if (scope) {
    const parsed = workspaceSlugSchema.safeParse(scope.workspaceSlug);
    if (!parsed.success || parsed.data !== scope.workspaceSlug) {
      throw new AppError("VALIDATION", "Invalid workspace URL. Refresh and try again.");
    }
  }
  const rate = checkRateLimit({
    bucket: "actions",
    identifier: actorId,
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.ok) {
    throw new AppError("CONFLICT", "Too many changes. Wait a moment and retry.");
  }
  const expensive = action === "generateExecutiveInsight" || action === "seedDemoWorkspace";
  if (
    expensive &&
    !checkRateLimit({
      bucket: "actions:" + action,
      identifier: actorId,
      limit: 5,
      windowMs: 60_000,
    }).ok
  ) {
    throw new AppError("CONFLICT", "Please wait a minute before trying this again.");
  }
  // Duplicate creation and sign-off clicks can produce multiple durable side
  // effects. Allow rapid board moves and toggles, which can legitimately recur.
  if (expensive || /^(create|invite|accept|add|review|decide|restore)/.test(action)) {
    const digest = createHash("sha256")
      .update(JSON.stringify([actorId, action, fields]))
      .digest("hex");
    if (
      !checkRateLimit({
        bucket: "actions:repeat",
        identifier: digest,
        limit: 1,
        windowMs: 2000,
      }).ok
    ) {
      throw new AppError("CONFLICT", "Already submitted. Check the result before retrying.");
    }
  }
}
