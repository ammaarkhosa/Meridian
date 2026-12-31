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

/** Maps known errors (Zod, AppError) to an ActionResult; rethrows unknown errors. */
export function toActionError(error: unknown): ActionResult<never> {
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
  throw error;
}
