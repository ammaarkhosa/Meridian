import { toNextJsHandler } from "better-auth/next-js";
import { connection, NextResponse } from "next/server";

import { auth } from "@/server/auth";
import { checkRateLimit, getClientIdentifier } from "@/server/lib/rate-limit";

const handler = toNextJsHandler(auth);

const SENSITIVE_AUTH_PATH =
  /\/(?:sign-in|sign-up|forget-password|request-password-reset|reset-password|change-password|delete-user)(?:\/|$)/i;

function applyAuthResponseHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  headers.set("Pragma", "no-cache");
  headers.set("Referrer-Policy", "no-referrer");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Vary", "Cookie, Origin");
  if (response.status === 429 && !headers.has("Retry-After")) {
    headers.set("Retry-After", headers.get("X-Retry-After") ?? "60");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function GET(request: Request) {
  await connection();
  const rate = checkRateLimit({
    bucket: "api:auth:get",
    identifier: getClientIdentifier(request),
    limit: 90,
    windowMs: 60_000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Too many authentication checks. Please wait a moment and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSec),
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }

  const res = await handler.GET(request);
  return applyAuthResponseHeaders(res);
}

export async function POST(request: Request) {
  await connection();
  const pathname = new URL(request.url).pathname;
  const isSensitive = SENSITIVE_AUTH_PATH.test(pathname);

  const rate = checkRateLimit({
    bucket: isSensitive ? "api:auth:sensitive" : "api:auth:post",
    identifier: getClientIdentifier(request),
    limit: isSensitive ? 20 : 60,
    windowMs: isSensitive ? 5 * 60_000 : 60_000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Too many authentication attempts. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSec),
          "X-RateLimit-Limit": String(rate.limit),
          "X-RateLimit-Remaining": "0",
          "Cache-Control": "no-store, no-cache, must-revalidate, private",
          "Referrer-Policy": "no-referrer",
        },
      },
    );
  }

  const res = await handler.POST(request);
  return applyAuthResponseHeaders(res);
}
