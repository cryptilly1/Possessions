import { expect, test, type Page } from "@playwright/test";

const KEY = "possession.house.v1";
const good = { id: "ext_hulu_2026-11-29", vendor: "Hulu", origin: "https://www.hulu.com", amountMinor: 1799, currency: "USD", cycle: "monthly" };

/** What the extension's bridge script does: post a message into the page from the page's own window. */
const fromBridge = (page: Page, message: unknown) => page.evaluate((m) => window.postMessage(m, window.location.origin), message);
const listenForAcks = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { __acks: unknown[] }).__acks = [];
    window.addEventListener("message", (e) => e.data?.type === "possession:ack" && (window as unknown as { __acks: unknown[] }).__acks.push(e.data));
  });
const acks = (page: Page) => page.evaluate(() => (window as unknown as { __acks: { ids: string[] }[] }).__acks);
const state = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);

test.beforeEach(async ({ page }) => {
  await page.goto("/extension");
  await expect(page.getByTestId("extension-status")).toBeVisible();
  await listenForAcks(page);
});

test("the page says plainly that nothing is connected, and clicking around does not fake it", async ({ page }) => {
  await expect(page.getByTestId("extension-status")).toHaveText("No extension has connected yet.");
  await page.getByRole("button", { name: "Simulate a detection" }).click();
  await expect(page.getByTestId("extension-status")).toHaveText("No extension has connected yet."); // a simulation is not a connection
  expect((await state(page)).house.crossing.extensionConnected).toBe(false);
});

test("a real hello from the extension connects it, but does not claim to watch your browsing", async ({ page }) => {
  await fromBridge(page, { type: "possession:extension", version: 1, extensionVersion: "0.1.0" });
  await expect(page.getByTestId("extension-status")).toHaveText("The extension has connected to this House.");
  const crossing = (await state(page)).house.crossing;
  expect(crossing.extensionConnected).toBe(true);
  expect(crossing.webVisitsObserved).toBe(false); // it reports checkouts, not visits
});

test("the extension never makes the House call a feeder unused: connecting changes no verdict", async ({ page }) => {
  await fromBridge(page, { type: "possession:extension", version: 1, extensionVersion: "0.1.0" });
  await expect(page.getByTestId("extension-status")).toContainText("has connected");
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k)!);
    const adobe = s.possessions.find((p: { id: string }) => p.id === "feeder_adobe");
    delete adobe.usageAttestedAt;
    adobe.usageChannels = ["web"]; // used in the browser, and the extension is installed
    localStorage.setItem(k, JSON.stringify(s));
  }, KEY);
  await page.goto("/dungeon?room=feeding");
  await expect(page.getByTestId("investigation-feeder_adobe").getByTestId("verdict-headline")).toHaveText("VERDICT: CAN'T TELL IF YOU USE IT");
});

test("detected checkouts land in Haunts for review, are acknowledged, and nothing enters the House by itself", async ({ page }) => {
  const before = (await state(page)).possessions.length;
  await fromBridge(page, { type: "possession:haunts", version: 1, haunts: [good] });
  await expect.poll(async () => (await acks(page)).length).toBeGreaterThan(0);
  expect((await acks(page))[0].ids).toEqual(["ext_hulu_2026-11-29"]);

  await page.goto("/haunts");
  const row = page.getByTestId("haunts").locator("li", { hasText: "Hulu checkout" });
  await expect(row).toContainText("Browser haunt");
  await expect(row).toContainText("$17.99");
  await expect(row).toContainText("https://www.hulu.com");
  expect((await state(page)).possessions.length).toBe(before); // a haunt is not a possession
});

test("what is already known is not offered again, but is still acknowledged so the extension forgets it", async ({ page }) => {
  await fromBridge(page, { type: "possession:haunts", version: 1, haunts: [{ ...good, id: "dup1", vendor: "Netflix", origin: "https://www.netflix.com" }, { ...good, id: "dup2", vendor: "Canva", origin: "https://www.canva.com" }, good, { ...good, id: "dup3" }] });
  await expect.poll(async () => (await acks(page)).length).toBeGreaterThan(0);
  expect((await acks(page))[0].ids.sort()).toEqual(["dup1", "dup2", "dup3", "ext_hulu_2026-11-29"]);
  const haunts = (await state(page)).haunts as { vendor: string }[];
  const count = (v: string) => haunts.filter((h) => h.vendor === v).length;
  expect(count("Hulu")).toBe(1); // sent twice in the batch, kept once
  expect(count("Canva")).toBe(1); // already waiting in the demo House, not doubled
  expect(count("Netflix")).toBe(0); // already a feeder, never offered again
});

test("deliveries that arrive back to back never create duplicates", async ({ page }) => {
  // The same candidate delivered several times in the same instant, as happens when the extension answers
  // both "hello" and "app-ready" while the House is still saving the first.
  await page.evaluate((m) => {
    for (let i = 0; i < 5; i++) window.postMessage(m, window.location.origin);
  }, { type: "possession:haunts", version: 1, haunts: [good] });
  await expect.poll(async () => (await acks(page)).length).toBe(5); // every delivery is acknowledged
  const hulus = ((await state(page)).haunts as { vendor: string }[]).filter((h) => h.vendor === "Hulu");
  expect(hulus).toHaveLength(1);
});

test("malformed or hostile payloads are refused", async ({ page }) => {
  const before = (await state(page)).haunts.length;
  await fromBridge(page, { type: "possession:haunts", version: 1, haunts: [{ ...good, id: "evil1", origin: "javascript:alert(1)" }, { ...good, id: "evil2", origin: "https://shop.example.com/checkout?token=secret" }, { ...good, id: "evil3", amountMinor: -1 }] });
  await expect.poll(async () => (await acks(page)).length).toBeGreaterThan(0);
  expect((await state(page)).haunts.length).toBe(before);
  await fromBridge(page, { type: "possession:haunts", version: 99, haunts: [good] });
  await fromBridge(page, "just a string");
  await fromBridge(page, null);
  await page.waitForTimeout(300);
  expect((await state(page)).haunts.length).toBe(before);
});

test("a message forged from another frame is ignored", async ({ page }) => {
  const before = (await state(page)).haunts.length;
  await page.evaluate((m) => {
    const f = document.createElement("iframe");
    f.sandbox.add("allow-scripts");
    f.srcdoc = `<script>parent.postMessage(${JSON.stringify(m)}, "*")</script>`;
    document.body.appendChild(f);
  }, { type: "possession:haunts", version: 1, haunts: [{ ...good, id: "forged", vendor: "Forged Corp" }] });
  await page.waitForTimeout(600);
  expect((await state(page)).haunts.length).toBe(before);
  expect((await state(page)).haunts.some((h: { vendor: string }) => h.vendor === "Forged Corp")).toBe(false);
  expect(await acks(page)).toEqual([]);
});

test("the sample store is a recurring checkout the extension recognises", async ({ page }) => {
  await page.goto("/demo-store/checkout");
  await expect(page.getByRole("heading", { name: "Complete your membership" })).toBeVisible();
  await expect(page.getByText("$14.99/month")).toBeVisible();
  await page.getByRole("button", { name: "Start Membership" }).click();
  await expect(page.getByRole("status")).toContainText("Nothing was submitted and nothing was charged");
});
