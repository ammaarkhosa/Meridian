import { connection, NextResponse } from "next/server";

import { checkRateLimit, getClientIdentifier } from "@/server/lib/rate-limit";
import { getSystemStatus } from "@/server/services/system.service";

export async function GET(request: Request) {
  // Always evaluate at request time; never prerender a health check.
  await connection();
  const rate = checkRateLimit({
    bucket: "api:health",
    identifier: getClientIdentifier(request),
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: "Too many health checks." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec), "Cache-Control": "no-store" },
      },
    );
  }
  const status = await getSystemStatus();
  return NextResponse.json(status, {
    status: status.database.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
