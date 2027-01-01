import { z } from "zod";

import { type AppErrorCode, isAppError } from "./errors";

/** Serialisable result returned from Server Actions to Client Components. */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | {
      ok: false;
      error: { code: AppErrorCode; message: string; fieldErrors?: Record<string, string[]> };
    };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

function isNextControlFlowError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("digest" in error)) return false;
  const digest = (error as { digest?: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"))
  );
}

/**
 * Maps known errors (Zod, AppError) to a safe ActionResult and sanitizes all
 * unexpected errors so stack traces, SQL details, or internal messages never
 * leak to the client. Next.js navigation control signals are preserved.
 */
export function toActionError(error: unknown): ActionResult<never> {
  if (isNextControlFlowError(error)) {
    throw error;
  }
  if (error instanceof z.ZodError) {
    const { fieldErrors } = z.flattenError(error);
    return {
      ok: false,
      error: {
        code: "VALIDATION",
        message: "Please check the highlighted fields.",
        fieldErrors: fieldErrors as Record<string, string[]>,
      },
    };
  }
  if (isAppError(error)) {
    return { ok: false, error: { code: error.code, message: error.message } };
  }
  return {
    ok: false,
    error: {
      code: "INTERNAL",
      message: "Something went wrong while completing your request. Please try again.",
    },
  };
}
