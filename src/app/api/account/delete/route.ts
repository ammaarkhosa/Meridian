import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { connection, NextResponse } from "next/server";
import { z } from "zod";

import { auth } from "@/server/auth";
import { readJsonBody } from "@/server/lib/json-body";
import { checkRateLimit } from "@/server/lib/rate-limit";
import { getSession } from "@/server/session";

const deleteAccountBodySchema = z.strictObject({
  password: z.string().min(1, "Enter your current password to confirm deletion.").max(128),
  confirmation: z.literal("DELETE", {
    message: 'Type "DELETE" to permanently remove your account.',
  }),
});

function deletionFailure(status: number) {
  const error =
    status === 409
      ? "Transfer ownership of shared workspaces before deleting your account."
      : "Unable to delete account. Verify your password and try again.";
  return NextResponse.json({ error }, { status: status >= 400 && status < 600 ? status : 500 });
}

export async function POST(request: Request) {
  await connection();

  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const rate = checkRateLimit({
      bucket: "api:account:delete",
      identifier: session.user.id,
      limit: 5,
      windowMs: 15 * 60_000,
    });
    if (!rate.ok) {
      return NextResponse.json(
        { error: "Too many account deletion attempts. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSec),
            "Cache-Control": "no-store, max-age=0",
          },
        },
      );
    }

    if (request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
    }
    const body = await readJsonBody(request, 4096);
    if (!body.ok) {
      return NextResponse.json({ error: body.message }, { status: body.status });
    }

    const parsed = deleteAccountBodySchema.safeParse(body.value);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid deletion request." },
        { status: 400 },
      );
    }

    const reqHeaders = await headers();
    const res = await auth.api.deleteUser({
      body: { password: parsed.data.password },
      headers: reqHeaders,
      asResponse: true,
    });

    if (!res.ok) {
      return deletionFailure(res.status);
    }

    const response = NextResponse.json(
      { ok: true, message: "Account permanently deleted." },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );

    // Forward Better Auth's session cookie clear headers to the browser.
    const setCookies = res.headers.getSetCookie();
    for (const cookie of setCookies) {
      response.headers.append("Set-Cookie", cookie);
    }

    return response;
  } catch (error) {
    if (error instanceof APIError) {
      const status =
        typeof error.statusCode === "number" && error.statusCode >= 400 ? error.statusCode : 400;
      return deletionFailure(status);
    }
    return NextResponse.json(
      { error: "Unable to complete account deletion right now." },
      { status: 500 },
    );
  }
}
