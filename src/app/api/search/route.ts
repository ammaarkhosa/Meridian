import { connection, NextResponse } from "next/server";
import { z } from "zod";

import { recordIdSchema, textValue } from "@/lib/validations/common";
import { AppError } from "@/server/lib/errors";
import { checkRateLimit } from "@/server/lib/rate-limit";
import { searchWorkspaceRecords } from "@/server/services/search.service";
import { getSession } from "@/server/session";

const searchQuerySchema = z.object({
  workspaceId: recordIdSchema,
  q: textValue
    .trim()
    .min(2, "Enter at least 2 characters to search.")
    .max(100, "Search query cannot exceed 100 characters."),
});

export async function GET(request: Request) {
  await connection();

  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const rate = checkRateLimit({
      bucket: "api:search",
      identifier: session.user.id,
      limit: 60,
      windowMs: 60_000,
    });
    if (!rate.ok) {
      return NextResponse.json(
        { error: "Too many search requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSec),
            "X-RateLimit-Limit": String(rate.limit),
            "X-RateLimit-Remaining": "0",
            "Cache-Control": "no-store, no-cache, must-revalidate, private",
            Vary: "Cookie, Origin",
          },
        },
      );
    }

    const url = new URL(request.url);
    if (
      url.searchParams.getAll("q").length > 1 ||
      url.searchParams.getAll("workspaceId").length > 1
    ) {
      return NextResponse.json({ error: "Duplicate search parameters." }, { status: 400 });
    }
    const parsed = searchQuerySchema.safeParse({
      workspaceId: url.searchParams.get("workspaceId") ?? "",
      q: url.searchParams.get("q") ?? "",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid search parameters." },
        { status: 400 },
      );
    }

    const result = await searchWorkspaceRecords(
      session.user.id,
      parsed.data.workspaceId,
      parsed.data.q,
    );

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-RateLimit-Limit": String(rate.limit),
        "X-RateLimit-Remaining": String(rate.remaining),
        Vary: "Cookie, Origin",
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      const status =
        error.code === "UNAUTHENTICATED"
          ? 401
          : error.code === "FORBIDDEN"
            ? 403
            : error.code === "NOT_FOUND"
              ? 404
              : 400;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json(
      { error: "Global search is temporarily unavailable. Please retry." },
      { status: 500 },
    );
  }
}
