export type AppErrorCode =
  "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "VALIDATION" | "CONFLICT" | "INTERNAL";

/**
 * Expected, user-presentable failure raised by domain services.
 * Unexpected errors should be thrown as-is and handled by error boundaries.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "AppError";
    this.code = code;
  }
}

export const isAppError = (error: unknown): error is AppError => error instanceof AppError;
