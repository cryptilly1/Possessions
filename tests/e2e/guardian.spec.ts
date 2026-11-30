import { expect, test, type Page } from "@playwright/test";

const KEY = "possession.house.v1";
const state = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);

test("the sample checkout warns before you pay, and Possess with protection adds it with a ritual and the way out", async ({ page, context }) => {
  await page.goto("/house");
  await expect(page.getByRole("heading", { name: "The House" })).toBeVisible();
  const before = (await state(page)).rituals.length;

  const store = await context.newPage();
  await store.goto("/demo-store/checkout");
  const ward = store.getByTestId("guardian");
  const warnings = ward.getByTestId("guardian-warnings");
  await expect(warnings).toContainText("Free for 7 days. The first charge of $14.99 lands on", { timeout: 15_000 });
  await expect(warnings).toContainText("$179.88 a year");
  await expect(warnings).toContainText("Leaving is hard here (4 of 5)");
  await expect(ward.getByTestId("guardian-difficulty")).toHaveAttribute("aria-label", "Leaving: 4 of 5");

  // The checkout itself is untouched: the person can still pay or leave.
  await expect(store.getByRole("button", { name: "Start Membership" })).toBeEnabled();

  await ward.getByTestId("guardian-protect").click();
  await expect(ward.getByTestId("guardian-done")).toContainText("Possessed with protection");

  await page.bringToFront();
  await expect.poll(async () => (await state(page)).possessions.some((p: { name: string }) => p.name === "Northwind Streaming"), { timeout: 15_000 }).toBe(true);
  const s = await state(page);
  const feeder = s.possessions.find((p: { name: string }) => p.name === "Northwind Streaming");
  expect(feeder).toMatchObject({ kind: "feeder", amountMinor: 1499, cycle: "monthly", cancelUrl: "/demo-store/account" });
  expect(feeder.trialEndsAt).toBeTruthy();
  expect(feeder.cancelSteps.length).toBeGreaterThan(2);
  expect(s.rituals.length).toBe(before + 1);
  const ritual = s.rituals.find((r: { possessionId?: string }) => r.possessionId === feeder.id);
  expect(ritual.label).toBe("Decide on Northwind Streaming before the trial turns into a charge");
  // Two days before the trial ends.
  expect(new Date(feeder.trialEndsAt).getTime() - new Date(ritual.dueAt).getTime()).toBe(2 * 86_400_000);

  // Pressing it again on a fresh visit never adds a second one.
  await store.reload();
  await store.getByTestId("guardian").getByTestId("guardian-protect").click();
  await page.bringToFront();
  await page.waitForTimeout(1500);
  expect((await state(page)).possessions.filter((p: { name: string }) => p.name === "Northwind Streaming")).toHaveLength(1);
});
