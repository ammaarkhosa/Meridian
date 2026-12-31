import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { routes } from "@/config/site";
import {
  getWorkspaceContextBySlug,
  listUserOrganizations,
  type UserOrganizationSummary,
  type WorkspaceContext,
} from "@/server/services/organization.service";

import { auth, type Session } from "./auth";

/**
 * Data Access Layer entry point for the current session.
 *
 * Reads request headers, so with Cache Components enabled any component that
 * calls this must render inside a <Suspense> boundary. Deduplicated per request.
 */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

/** Returns the session or redirects to sign-in. Use in protected routes/actions. */
export async function requireSession(returnTo?: string): Promise<Session> {
  const session = await getSession();
  if (!session) {
    const target = returnTo
      ? `${routes.signIn}?next=${encodeURIComponent(returnTo)}`
      : routes.signIn;
    redirect(target);
  }
  return session;
}

export type ActiveWorkspaceAccess = WorkspaceContext & {
  session: Session;
  organizations: UserOrganizationSummary[];
};

/**
 * Authenticates the user and verifies active membership in the requested
 * workspace slug. Deduplicated per request across layout and page components.
 */
export const requireWorkspaceAccess = cache(
  async (slug: string): Promise<ActiveWorkspaceAccess> => {
    const session = await requireSession(routes.workspace(slug));
    const [context, organizations] = await Promise.all([
      getWorkspaceContextBySlug(session.user.id, slug),
      listUserOrganizations(session.user.id),
    ]);

    if (!context) {
      if (organizations.length === 0) {
        redirect(routes.onboarding);
      }
      notFound();
    }

    return {
      ...context,
      session,
      organizations,
    };
  },
);
