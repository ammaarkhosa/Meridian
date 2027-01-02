// Destructive only to a newly generated fixture account on a disposable local database.
// Never use an app pointing at a shared or production database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

if (process.env.MERIDIAN_DISPOSABLE_QA !== "1")
  throw new Error("Use an isolated test database and set MERIDIAN_DISPOSABLE_QA=1.");
const baseURL = "http://127.0.0.1:3321";
const out = ".qa-local/screens";
await mkdir(out, { recursive: true });
const id = randomUUID().slice(0, 8);
const slug = "cedar-" + id;
const root = "/w/" + slug;
const browser = await chromium.launch({
  channel: process.env.QA_BROWSER ?? "chrome",
  headless: true,
});
const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const findings = [];
const errors = [];
let chaos = false;
page.on("pageerror", (error) => errors.push("page exception " + error.name));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  if (chaos && message.text().includes("Failed to load resource")) return;
  errors.push(message.text().split("\n")[0].slice(0, 100));
});
const wait = async () => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(420);
};
const goto = async (path) => {
  await page.goto(path, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator("body").getByText(/\S/).first().waitFor({ state: "attached" });
  await page.waitForFunction(() => document.body.innerText.trim().length > 30);
  if (path.startsWith(root))
    await page.waitForFunction(() => document.querySelector("main")?.innerText.trim().length > 10);
  await wait();
};
async function shot(name, width) {
  const metrics = await page.evaluate(() => {
    const extra = document.documentElement.scrollWidth - innerWidth;
    const bad = Array.from(document.querySelectorAll("main *"))
      .filter((el) => {
        const b = el.getBoundingClientRect();
        if (b.right < innerWidth + 2 || !b.width || b.left >= innerWidth) return false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (["auto", "hidden", "scroll", "clip"].includes(getComputedStyle(p).overflowX))
            return false;
        }
        return true;
      })
      .slice(0, 3)
      .map((el) => el.tagName + "." + String(el.className).slice(0, 44));
    return {
      extra,
      bad,
      crash:
        Array.from(document.querySelectorAll('[role="alert"] h2')).some((heading) =>
          heading.textContent.endsWith("could not be displayed"),
        ) ||
        /Unable to load this workspace view|Something went wrong|Application error|hit an unexpected/.test(
          document.body.innerText,
        ),
    };
  });
  if (metrics.extra > 0 || metrics.crash) findings.push({ name, width, ...metrics });
  if (metrics.bad.length) console.log("check", name, width, metrics.bad);
  await page.screenshot({ path: out + "/" + name + "-" + width + ".png", animations: "disabled" });
}
async function capture(name, path) {
  if (path) await goto(path);
  console.log("review", name);
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(170);
    await shot(name, width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
const submit = () => page.locator("form button[type=submit]").first().click();
const rowPath = async (type) => {
  const href = await page
    .locator('main a[href^="' + root + "/" + type + '/"]')
    .first()
    .getAttribute("href", { timeout: 5000 })
    .catch(() => null);
  if (href) return href;
  const r = await ctx.request.get("/api/search?workspaceId=" + workspaceId + "&q=Northstar");
  const records = (await r.json()).groups?.[type] ?? [];
  return records[0]?.href;
};
let workspaceId;
const search = page.locator("[cmdk-input]");
async function openSearch() {
  await page.keyboard.press("Control+k");
  await search.waitFor();
}
try {
  for (const path of ["/terms", "/privacy-policy", "/.well-known/assetlinks.json"]) {
    const res = await ctx.request.get(path, { maxRedirects: 0 });
    assert.equal(res.status(), 200);
    if (path.endsWith(".json")) {
      assert.match(res.headers()["content-type"], /application\/json/);
      assert.ok(Array.isArray(await res.json()));
    }
  }
  await capture("home", "/");
  for (const label of ["Board", "Pipeline", "Sign-off", "Search", "Timeline"]) {
    await page.locator("#product-stage").getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(480);
    await capture("preview-" + label);
  }
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await goto("/");
  assert.equal(await page.locator("html.lenis").count(), 0);
  await shot("dark", 1440);
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "light" });
  for (const [label, path] of [
    ["privacy", "/privacy-policy"],
    ["terms", "/terms"],
    ["invite", "/invite/invalid-fixture"],
    ["sign-in", "/sign-in?next=a&next=b"],
    ["sign-up", "/sign-up"],
  ])
    await capture(label, path);
  await page.fill("#signup-name", " ");
  await page.fill("#signup-email", "bad-value");
  await page.fill("#signup-password", "short");
  await submit();
  await page.locator('input[aria-invalid="true"]').first().waitFor();
  await page.fill("#signup-name", "Taylor Hart");
  await page.fill("#signup-email", "qa-" + id + "@example.com");
  await page.fill("#signup-password", randomUUID());
  await submit();
  await page.waitForURL("**/onboarding");
  await page.locator("#workspace-name").waitFor();
  await wait();
  await capture("onboarding");
  await page.fill("#workspace-name", "Cedar Studio");
  await page.fill("#workspace-slug", slug);
  await page
    .locator("form button[type=submit]")
    .first()
    .evaluate((el) => {
      el.click();
      el.click();
    });
  await page.waitForURL("**" + root);
  const seed = page.getByRole("button", { name: /Load sample data/ }).first();
  await seed.waitFor();
  await wait();
  await capture("empty");
  await seed.click();
  await page
    .getByText(/Northstar/i)
    .first()
    .waitFor();
  await wait();
  await capture("overview", root);
  await page.setViewportSize({ width: 320, height: 720 });
  const quick = page.getByRole("button", { name: "Quick actions", exact: true });
  await quick.click();
  await page.getByRole("menu").first().waitFor();
  await shot("quick-actions", 320);
  await page.keyboard.press("Escape");
  await page.getByRole("menu").first().waitFor({ state: "hidden" });
  await page.keyboard.press("/");
  await search.waitFor();
  assert.ok(await search.evaluate((el) => el === document.activeElement));
  assert.equal(await page.locator("html.lenis").count(), 0);
  const panel = page.locator('[data-panel="search"]');
  const bounds = await panel.boundingBox();
  assert.ok(bounds && Math.abs(bounds.y + bounds.height - 720) < 2 && bounds.width <= 320);
  await shot("search-mobile", 320);
  await search.fill("p");
  await page.getByRole("button", { name: "Clear search query" }).click();
  assert.equal(await search.inputValue(), "");
  const handle = await panel.locator("[data-sheet-grip]").boundingBox();
  assert.ok(handle);
  const gripY = handle.y + handle.height / 2;
  await page.mouse.move(160, gripY);
  await page.mouse.down();
  await page.mouse.move(160, gripY + 130, { steps: 12 });
  await page.waitForFunction(
    () =>
      document.querySelector('[data-panel="search"]')?.getBoundingClientRect().bottom >
      innerHeight + 10,
  );
  await page.mouse.up();
  await search.waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSearch();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await search.waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 844, height: 390 });
  await wait();
  await shot("landscape", 844);
  await page.setViewportSize({ width: 1440, height: 900 });
  const network = await ctx.newCDPSession(page);
  await network.send("Network.enable");
  await network.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 400,
    downloadThroughput: 50000,
    uploadThroughput: 25000,
    connectionType: "cellular3g",
  });
  await openSearch();
  const real = page.waitForResponse((r) => r.url().includes("/api/search?"));
  await search.fill("Northstar");
  const reply = await real;
  assert.equal(reply.status(), 200);
  workspaceId = new URL(reply.url()).searchParams.get("workspaceId");
  const records = await reply.json();
  await network.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
    connectionType: "wifi",
  });
  await network.detach();
  assert.ok(records.totalCount > 0);
  await wait();
  await shot("search", 1440);
  await page.keyboard.press("Escape");
  await search.waitFor({ state: "hidden" });
  await openSearch();
  assert.equal(await search.inputValue(), "");
  const beforeTheme = await page.evaluate(() =>
    document.documentElement.classList.contains("dark"),
  );
  await page
    .getByRole("option", { name: beforeTheme ? "Light theme" : "Dark theme", exact: true })
    .click();
  await page.waitForFunction(
    (before) => document.documentElement.classList.contains("dark") !== before,
    beforeTheme,
  );
  await page.setViewportSize({ width: 320, height: 720 });
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  await undo.waitFor();
  await page.waitForFunction(
    () => {
      const toast = document.querySelector("[data-sonner-toast]");
      const nav = document.querySelector('nav[aria-label="Mobile quick navigation"]');
      return (
        toast && nav && toast.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top
      );
    },
    undefined,
    { timeout: 3500 },
  );
  await shot("theme-undo", 320);
  await undo.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(
    (before) => document.documentElement.classList.contains("dark") === before,
    beforeTheme,
  );
  for (const type of ["projects", "tasks", "time"]) {
    const csv = await ctx.request.get("/api" + root + "/reports/export?type=" + type);
    assert.equal(csv.status(), 200);
    assert.match(csv.headers()["content-type"], /text\/csv/);
    assert.ok((await csv.text()).split("\n").length > 1);
  }
  const duplicate = await ctx.request.get("/api" + root + "/reports/export?type=tasks&type=time");
  assert.equal(duplicate.status(), 400);
  for (const name of [
    "projects",
    "tasks",
    "clients",
    "documents",
    "inbox",
    "time",
    "budgets",
    "approvals",
    "reports",
    "automations",
    "portal",
    "team",
    "activity",
    "settings",
    "settings/profile",
  ]) {
    const list = root + "/" + name;
    await capture(name.replace("/", "-"), list);
    if (name === "projects") {
      const inspect = page.getByRole("button", { name: /^Inspect / }).first();
      await inspect.click();
      const inspector = page.locator('[data-panel="record"]');
      const tabs = inspector.getByRole("tab");
      await tabs.first().focus();
      await page.keyboard.press("ArrowRight");
      await tabs.nth(1).and(page.locator('[aria-selected="true"]')).waitFor();
      assert.equal(
        await tabs.nth(1).getAttribute("aria-controls"),
        await inspector.getByRole("tabpanel").getAttribute("id"),
      );
      assert.match(
        await inspector.getByRole("link", { name: /documents/i }).getAttribute("href"),
        /[?&]project=/,
      );
      await shot("project-inspector", 1440);
      await page.setViewportSize({ width: 320, height: 720 });
      await shot("project-inspector", 320);
      assert.ok(
        await inspector
          .locator('[aria-label="Stage progression"] button span')
          .evaluateAll(
            (labels) =>
              labels.length > 0 && labels.every((el) => el.scrollWidth <= el.clientWidth + 1),
          ),
      );
      await page.keyboard.press("Escape");
      await inspector.waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    if (name === "inbox") {
      await page.setViewportSize({ width: 1024, height: 768 });
      await shot("inbox", 1024);
      const rows = page.locator("main [data-queue-item]:visible");
      await rows.first().waitFor();
      await page.keyboard.press("j");
      assert.ok(await rows.first().evaluate((el) => document.activeElement === el));
      await page.keyboard.press("j");
      await page.keyboard.press("k");
      assert.ok(await rows.first().evaluate((el) => document.activeElement === el));
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    if (name === "time") {
      const draft = page.getByPlaceholder("What are you working on?");
      await draft.fill("Timer recovery fixture");
      await page.waitForFunction(() =>
        Object.keys(localStorage).some(
          (key) =>
            key.startsWith('["meridian_timer",') &&
            JSON.parse(localStorage.getItem(key)).description === "Timer recovery fixture",
        ),
      );
      const key = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith('["meridian_timer",'));
        const value = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(
          key,
          JSON.stringify({ ...value, projectId: "missing-project", accumulatedSec: 185 }),
        );
        return key;
      });
      await goto(list);
      await page.getByText(/timer.s project is unavailable/i).waitFor();
      assert.equal(await draft.inputValue(), "Timer recovery fixture");
      assert.ok(await page.getByRole("button", { name: "Save", exact: true }).isDisabled());
      await page.getByText("00:03:05", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Discard timer" }).click();
      await page.waitForFunction(
        (k) => JSON.parse(localStorage.getItem(k)).accumulatedSec === 0,
        key,
      );
    }
    if (["projects", "clients", "documents"].includes(name)) {
      const link = (await rowPath(name)) ?? records.groups[name]?.[0]?.href;
      if (link) await capture(name + "-detail", link);
      else findings.push("Missing detail route for " + name);
    }
  }
  await goto(root);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await wait();
  await shot("overview-dark", 1440);
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await openSearch();
  chaos = true;
  let mode = "500";
  const empty = { projects: [], tasks: [], documents: [], clients: [], approvals: [] };
  await page.route("**/api/search?*", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q");
    const result = { query: q, totalCount: 0, groups: empty };
    if (mode === "500") return route.fulfill({ status: 500, body: "Unavailable" });
    if (mode === "broken") return route.fulfill({ contentType: "application/json", body: "{bad" });
    if (mode === "timeout") {
      await new Promise((r) => setTimeout(r, 11500));
      return route.abort().catch(() => {});
    }
    if (mode === "partial")
      return route.fulfill({
        json: {
          ...result,
          groups: {
            ...empty,
            projects: [...records.groups.projects, { id: null, href: "javascript:void(0)" }],
          },
        },
      });
    if (mode === "slow") await new Promise((r) => setTimeout(r, 1400));
    return route.fulfill({ json: result });
  });
  mode = "slow";
  const sent = page.waitForRequest((request) => request.url().includes("q=replaced-query"));
  await search.fill("replaced-query");
  await sent;
  mode = "empty";
  await search.fill("fresh-query");
  await page.getByText(/No matches for.*fresh-query/).waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await page.getByRole("button", { name: /retry/i }).count(), 0);
  assert.ok(await page.getByText(/No matches for.*fresh-query/).isVisible());
  for (const kind of ["500", "broken", "timeout"]) {
    mode = kind;
    await search.fill("check-" + kind);
    const retry = page.getByRole("button", { name: /retry/i });
    await retry.waitFor({ timeout: 22000 });
    await shot("error-" + kind, 1440);
    mode = "slow";
    await retry.click();
    await retry.waitFor({ state: "hidden" });
    await page.waitForTimeout(1800);
    assert.equal(await retry.isVisible(), false);
  }
  mode = "partial";
  await search.fill("Northstar");
  await page.getByText("Some results could not be displayed.").waitFor();
  await page.getByRole("option", { name: /Northstar Cloud Modernization/ }).waitFor();
  assert.equal(await page.locator('a[href^="javascript:"]').count(), 0);
  await shot("partial", 1440);
  mode = "empty";
  await search.fill('<img src=x onerror="window.__unexpected=1">');
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(() => window.__unexpected), undefined);
  await shot("empty-search", 1440);
  await page.keyboard.press("Escape");
  await ctx.setOffline(true);
  await page
    .getByText(/offline/i)
    .first()
    .waitFor();
  await shot("offline", 1440);
  await ctx.setOffline(false);
  await page.waitForTimeout(600);
  chaos = false;
  console.log("Checked", JSON.stringify({ findings, errors }));
  assert.deepEqual(findings, []);
  assert.deepEqual(errors, []);
} catch (error) {
  console.error("Stopped on", new URL(page.url()).pathname, JSON.stringify({ findings, errors }));
  await page.screenshot({ path: out + "/failure.png" });
  throw error;
} finally {
  await browser.close();
}
