/**
 * Strict origin allow-list and localhost detection shared across `proxy.ts`
 * and Better Auth. Never uses wildcard `*` CORS on authenticated routes.
 */

export function normalizeOrigin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getTrustedOrigins(): string[] {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ];

  const unique = new Set<string>();
  for (const candidate of candidates) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) unique.add(normalized);
  }
  return Array.from(unique);
}

export function isAllowedOrigin(originHeader: string | null, requestOrigin: string): boolean {
  if (!originHeader) return true;
  const normalized = normalizeOrigin(originHeader);
  if (!normalized) return false;
  if (normalized === requestOrigin) return true;
  return getTrustedOrigins().includes(normalized);
}

export function isLocalHost(hostHeader: string | null | undefined): boolean {
  if (!hostHeader) return true;
  const trimmed = hostHeader.trim().toLowerCase();
  let hostname = trimmed;
  if (trimmed.startsWith("[")) {
    const endIdx = trimmed.indexOf("]");
    hostname = endIdx > 0 ? trimmed.slice(1, endIdx) : trimmed;
  } else {
    hostname = trimmed.split(":")[0] ?? "";
  }
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "0.0.0.0" ||
    hostname.endsWith(".localhost")
  );
}
