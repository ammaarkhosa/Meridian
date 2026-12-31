import { createAuthClient } from "better-auth/react";

/**
 * Browser-side Better Auth client (sign in, sign up, sign out, useSession).
 * Prefers the active browser origin at runtime so local ports, preview deploys,
 * and custom production domains never hit stale build-time origins.
 */
export const authClient = createAuthClient({
  // Email forms navigate only after verifying the response and local return path.
  disableDefaultFetchPlugins: true,
  baseURL: typeof window !== "undefined" ? window.location.origin : process.env.NEXT_PUBLIC_APP_URL,
});

export const { signIn, signUp, signOut, useSession } = authClient;
