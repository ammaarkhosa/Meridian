import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";

import nextConfig from "../next.config";
import { proxy } from "../src/proxy";

const request = (path: string) => new NextRequest("https://meridian.example" + path);

test("Local files and debug endpoints are rejected without redirecting to sign-in", () => {
  for (const path of [
    "/.git/HEAD",
    "/.env",
    "/.DS_Store",
    "/logs/.hidden",
    "/w/demo/.env.local",
    "/.well-known/.env",
    "/%2eenv",
    "/db.SQL",
    "/exports/file.bak",
    "/snapshot.zip",
    "/client.js.map",
    "/_next/static/chunks/test.js.map",
    "/debug",
    "/api/debug/config",
    "/__debug__/",
  ]) {
    const response = proxy(request(path));
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("location"), null);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("Discovery, auth, search, workspace and ordinary public assets still pass through", () => {
  for (const path of [
    "/",
    "/.well-known/assetlinks.json",
    "/.well-known/security.txt",
    "/api/auth/get-session",
    "/api/search?q=.env",
    "/w/debug/projects",
    "/w/team/docs",
    "/api/w/team/reports/export?type=time",
    "/icons/icon-512.png",
    "/robots.txt",
    "/manifest.webmanifest",
  ]) {
    assert.equal(proxy(request(path)).headers.get("x-middleware-next"), "1", path);
  }
});

test("Preview and staging pages opt out of indexing while production APIs stay private", async () => {
  const original = { ...process.env };
  try {
    for (const [deployment, target, expected] of [
      ["preview", "preview", true],
      ["preview", "staging", true],
      ["production", "production", false],
      ["staging", "", true],
      ["production", "", false],
    ] as const) {
      process.env.VERCEL_ENV = deployment;
      process.env.VERCEL_TARGET_ENV = target;
      const rules = await nextConfig.headers!();
      const noindex = (pattern: string) =>
        rules.some(
          (rule) =>
            rule.source === pattern &&
            rule.headers.some((h) => h.key === "X-Robots-Tag" && h.value.includes("noindex")),
        );
      assert.equal(noindex("/(.*)"), expected, deployment);
      assert.equal(noindex("/api/:path*"), true);
    }
  } finally {
    for (const key of ["VERCEL_ENV", "VERCEL_TARGET_ENV"]) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
});
