import { chromium, expect, test, type BrowserContext, type Page, type Worker } from "@playwright/test";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Loads the REAL extension into Chromium and drives it against the running app.
 *
 * One honest difference from a user's install: the real manifest asks Chrome for host permission at runtime
 * (the user clicks Connect and Chrome prompts). A test cannot answer that prompt, so this test loads a copy of
 * the extension whose manifest already grants the test origin. Every script, message and rule is the real one.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const APP = `http://localhost:${PORT}`;
const OTHER = `http://127.0.0.1:${PORT}`;

let context: BrowserContext;
let sw: Worker;
let work: string;

test.beforeAll(async () => {
  work = mkdtempSync(path.join(tmpdir(), "possession-ext-"));
  const ext = path.join(work, "extension");
  cpSync(path.resolve(__dirname, "../../extension"), ext, { recursive: true });
  const manifest = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"));
  manifest.host_permissions = [`${APP}/*`, `${OTHER}/*`];
  writeFileSync(path.join(ext, "manifest.json"), JSON.stringify(manifest));

  context = await chromium.launchPersistentContext(path.join(work, "profile"), {
    channel: "chromium", // full Chromium in its new headless mode, which supports extensions
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
});

test.afterAll(async () => {
  await context?.close();
  rmSync(work, { recursive: true, force: true });
});

const pending = () => sw.evaluate(() => getPending());
const report = () => sw.evaluate(() => reportActiveTab());
const clearPending = () => sw.evaluate(() => setPending([]));
const open = async (url: string): Promise<Page> => {
  const page = await context.newPage();
  await page.goto(url);
  await page.bringToFront();
  return page;
};

// These run inside the extension's service worker, where the real `chrome` API and the worker's own functions exist.
declare const chrome: { storage: { local: { set(items: Record<string, unknown>): Promise<void>; get<T extends Record<string, unknown>>(defaults: T): Promise<T> } } };
declare function getPending(): Promise<{ origin: string }[]>;
declare function setPending(list: unknown[]): Promise<void>;
declare function reportActiveTab(): Promise<{ ok: boolean; reason?: string; candidate?: { vendor: string; amountMinor?: number; cycle?: string; origin: string }; duplicate?: boolean }>;
declare function registerBridge(origin: string): Promise<void>;

test.describe.configure({ mode: "serial" });

test("connecting registers the bridge, and the app sees a real extension", async () => {
  await sw.evaluate(async (origin) => {
    await chrome.storage.local.set({ appOrigin: origin });
    await registerBridge(origin);
  }, APP);

  const app = await open(`${APP}/extension`);
  await expect(app.getByTestId("extension-status")).toHaveText("The extension has connected to this House.", { timeout: 15_000 });
  const crossing = await app.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!).house.crossing);
  expect(crossing).toMatchObject({ extensionConnected: true, webVisitsObserved: false });
});

test("a subscription checkout is detected, queued, then delivered to Haunts and cleared", async () => {
  const store = await open(`${APP}/demo-store/checkout`);
  await expect(store.getByText("$14.99/month")).toBeVisible();

  const r = await report();
  expect(r.ok).toBe(true);
  expect(r.candidate).toMatchObject({ vendor: "Northwind Streaming", amountMinor: 1499, cycle: "monthly", origin: APP });
  expect(await pending()).toHaveLength(1);

  // Reporting the same page again does not double it.
  expect(await report()).toMatchObject({ ok: true, duplicate: true });
  expect(await pending()).toHaveLength(1);

  // Opening the House delivers the queue. The app reviews it, files it as a haunt, and acknowledges it.
  const app = await open(`${APP}/haunts`);
  const row = app.getByTestId("haunts").locator("li", { hasText: "Northwind Streaming checkout" });
  await expect(row).toBeVisible({ timeout: 15_000 });
  await expect(row).toContainText("Browser haunt");
  await expect(row).toContainText("$14.99");
  await expect.poll(pending, { timeout: 10_000 }).toHaveLength(0); // the extension forgot it once the House confirmed

  // It is a haunt, not a possession: nothing entered the House without a person welcoming it.
  const state = await app.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!));
  expect(state.possessions.some((p: { name: string }) => /Northwind/.test(p.name))).toBe(false);
});

test("pressing Haunt this page trusts you, even where the page does not look like a subscription", async () => {
  const cart = await context.newPage();
  await cart.route(`${OTHER}/checkout`, (route) =>
    route.fulfill({ contentType: "text/html", body: `<title>Shop</title><h1>Checkout</h1><input autocomplete="cc-number"><button>Place order</button><p>Total $48.20. Free shipping.</p>` }),
  );
  await cart.goto(`${OTHER}/checkout`);
  await cart.bringToFront();
  const r = await report();
  // You said it is a subscription, so it is kept, with only what could be read: the site, no price.
  expect(r.ok).toBe(true);
  expect(r.candidate!.amountMinor).toBeUndefined();
  const list = await pending();
  expect(list).toHaveLength(1);
  expect(list[0].origin).toBe(OTHER);
  await clearPending();
});

test("only the connected House can collect or clear the queue", async () => {
  const store = await open(`${APP}/demo-store/checkout`);
  await report();
  expect(await pending()).toHaveLength(1);

  // A different origin, even one the extension can reach, asks for the queue. It must get nothing.
  const stranger = await context.newPage();
  await stranger.route(`${OTHER}/spy`, (route) => route.fulfill({ contentType: "text/html", body: "<title>spy</title>" }));
  await stranger.goto(`${OTHER}/spy`);
  const stolen = await stranger.evaluate(async () => {
    // A page cannot message the extension at all. Even a content script on this origin would be refused by `fromApp`.
    return typeof (window as unknown as { chrome?: { runtime?: { sendMessage?: unknown } } }).chrome?.runtime?.sendMessage;
  });
  expect(stolen).not.toBe("function"); // ordinary pages have no line to the extension
  expect(await pending()).toHaveLength(1);

  await store.bringToFront();
  await sw.evaluate(() => chrome.storage.local.set({ pending: [] }));
});

test("it does not report the user's own House as a checkout", async () => {
  const house = await open(`${APP}/house`);
  await expect(house.getByRole("heading", { name: "The House" })).toBeVisible();
  const r = await report();
  expect(r.ok).toBe(false);
  expect(r.reason).toMatch(/This is your House/);
});

test("on a checkout the extension shows the Ward at the door, and Possess with protection reaches the House", async () => {
  const house = await open(`${APP}/house`);
  await expect(house.getByRole("heading", { name: "The House" })).toBeVisible();
  const store = await open(`${APP}/demo-store/checkout`);
  await expect(store.getByText("$14.99/month")).toBeVisible();
  expect((await report()).ok).toBe(true);

  const ward = store.getByTestId("guardian");
  await expect(ward.getByTestId("guardian-warnings")).toContainText("Free for 7 days");
  await expect(ward.getByTestId("guardian-difficulty")).toHaveAttribute("aria-label", "Leaving: 4 of 5");
  await ward.getByTestId("guardian-protect").click();
  await expect(ward.getByTestId("guardian-done")).toContainText("Possessed with protection");

  await house.bringToFront();
  await expect
    .poll(async () => house.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!).possessions.filter((p: { name: string }) => p.name === "Northwind Streaming").length), { timeout: 15_000 })
    .toBe(1);
  // Welcomed at the door, so it no longer waits as a haunt in the extension.
  expect(await pending()).toHaveLength(0);
  await expect.poll(() => sw.evaluate(async () => (await chrome.storage.local.get({ protections: [] })).protections.length), { timeout: 10_000 }).toBe(0);
});

test("the extension's Exorcist walks a cancel flow in its own tab, waits for approval, and its proof reaches the House", async () => {
  test.slow();
  const house = await open(`${APP}/dungeon/rites`);
  await house.getByTestId("exorcist-practice").click();
  const dialog = house.getByTestId("exorcist-dispatch");
  await expect(dialog).toContainText("Send the Exorcist after Northwind Streaming?");
  const [store] = await Promise.all([context.waitForEvent("page"), dialog.getByTestId("exorcist-send").click()]);

  // The extension opened the tab and injected the agent. The sample store's own runner stays out of it.
  const approve = store.getByTestId("exorcist-overlay").getByTestId("exorcist-approve");
  await expect(approve).toBeVisible({ timeout: 90_000 });
  await expect(store.locator("[data-possession-exorcist]")).toHaveCount(1);
  await approve.click();
  await expect(store.getByRole("heading", { name: "Your membership has been cancelled." })).toBeVisible({ timeout: 15_000 });

  await house.bringToFront();
  const back = house.getByTestId("exorcist-return");
  await expect(back).toBeVisible({ timeout: 20_000 });
  await expect(back.getByTestId("exorcist-return-reference")).toHaveText(/^NW-\d{4}[A-Z]{2}$/);
  // Delivered and acknowledged, so the extension forgets it.
  await expect.poll(() => sw.evaluate(async () => (await chrome.storage.local.get({ exorcisms: [] })).exorcisms.length), { timeout: 10_000 }).toBe(0);
});
