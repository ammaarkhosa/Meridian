/** Only root-relative routes are valid for client navigation and auth redirects. */
export function isInternalPath(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 2048) return false;
  if (value.startsWith("//") || value.includes("\\") || /\s/.test(value)) return false;
  try {
    const base = "https://meridian.invalid";
    const url = new URL(value, base);
    return url.origin === base && !url.pathname.startsWith("//");
  } catch {
    return false;
  }
}

export function safeWebsite(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.username || url.password || value.includes("\\")) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
