import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { and, eq, inArray, sql } from "drizzle-orm";

import { siteConfig } from "@/config/site";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/lib/env";
import { getTrustedOrigins } from "@/lib/origins";

const trustedOrigins = getTrustedOrigins();
const useSecureCookies =
  env.NODE_ENV === "production" &&
  (env.BETTER_AUTH_URL.startsWith("https://") || Boolean(process.env.VERCEL));

export const auth = betterAuth({
  appName: siteConfig.name,
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async (deletingUser) => {
        const ownedMemberships = await db
          .select({
            organizationId: schema.organizationMembers.organizationId,
            organizationName: schema.organizations.name,
          })
          .from(schema.organizationMembers)
          .innerJoin(
            schema.organizations,
            eq(schema.organizationMembers.organizationId, schema.organizations.id),
          )
          .where(
            and(
              eq(schema.organizationMembers.userId, deletingUser.id),
              eq(schema.organizationMembers.role, "owner"),
              eq(schema.organizationMembers.status, "active"),
            ),
          );

        if (ownedMemberships.length === 0) return;

        const orgIds = ownedMemberships.map((m) => m.organizationId);
        const counts = await db
          .select({
            organizationId: schema.organizationMembers.organizationId,
            activeMembers: sql<number>`count(*)::int`,
            activeOwners: sql<number>`count(*) filter (where ${schema.organizationMembers.role} = 'owner')::int`,
          })
          .from(schema.organizationMembers)
          .where(
            and(
              inArray(schema.organizationMembers.organizationId, orgIds),
              eq(schema.organizationMembers.status, "active"),
            ),
          )
          .groupBy(schema.organizationMembers.organizationId);

        const countMap = new Map(counts.map((c) => [c.organizationId, c]));
        const soloOrgIds: string[] = [];
        const blockedNames: string[] = [];

        for (const membership of ownedMemberships) {
          const stat = countMap.get(membership.organizationId);
          const totalMembers = stat?.activeMembers ?? 1;
          const totalOwners = stat?.activeOwners ?? 1;

          if (totalMembers <= 1) {
            soloOrgIds.push(membership.organizationId);
          } else if (totalOwners <= 1) {
            blockedNames.push(membership.organizationName);
          }
        }

        if (blockedNames.length > 0) {
          throw new APIError("CONFLICT", {
            message: `Transfer ownership of ${blockedNames.join(", ")} before deleting your account.`,
          });
        }

        // Remove single-member organizations owned solely by the deleting user so no orphaned data remains.
        if (soloOrgIds.length > 0) {
          await db.delete(schema.organizations).where(inArray(schema.organizations.id, soloOrgIds));
        }
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh expiry daily
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },
  advanced: {
    cookiePrefix: "meridian",
    useSecureCookies,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: useSecureCookies,
      path: "/",
    },
  },
  // `nextCookies` must be the last plugin so Server Actions can set cookies.
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
export type AuthUser = Session["user"];
