import { connection, NextResponse } from "next/server";
import { z } from "zod";

import { workspaceSlugSchema } from "@/lib/validations/workspace";
import { AppError } from "@/server/lib/errors";
import { checkRateLimit } from "@/server/lib/rate-limit";
import { getWorkspaceContextBySlug } from "@/server/services/organization.service";
import { exportWorkspaceReportCsv } from "@/server/services/report.service";
import { getSession } from "@/server/session";

const reportTypeSchema = z.enum(["projects", "time", "tasks"]);

export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  await connection();

  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const rate = checkRateLimit({
      bucket: "api:reports:export",
      identifier: session.user.id,
      limit: 20,
      windowMs: 60_000,
    });
    if (!rate.ok) {
      return NextResponse.json(
        { error: "Too many CSV export requests. Please wait a minute and retry." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSec),
            "Cache-Control": "no-store, max-age=0",
          },
        },
      );
    }

    const { slug } = await context.params;
    const validSlug = workspaceSlugSchema.safeParse(slug);
    if (!validSlug.success || validSlug.data !== slug) {
      return NextResponse.json({ error: "Invalid workspace URL." }, { status: 400 });
    }
    const workspace = await getWorkspaceContextBySlug(session.user.id, slug);
    if (!workspace) {
      return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
    }

    const url = new URL(request.url);
    const rawType = url.searchParams.get("type") ?? "projects";
    const parsedType = reportTypeSchema.safeParse(rawType);
    if (!parsedType.success || url.searchParams.getAll("type").length > 1) {
      return NextResponse.json(
        { error: "Invalid export type. Expected projects, time, or tasks." },
        { status: 400 },
      );
    }
    const reportType = parsedType.data;

    const { filename, csv } = await exportWorkspaceReportCsv(
      session.user.id,
      workspace.organization.id,
      reportType,
    );

    const safeFilename =
      filename
        .replace(/[/\\]/g, "_")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .replace(/^\.+/, "")
        .slice(0, 120) || "meridian-export.csv";
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-site",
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
    return NextResponse.json({ error: "Failed to generate report export." }, { status: 500 });
  }
}
