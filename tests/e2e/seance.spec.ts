import { expect, test, type Page } from "@playwright/test";
import type { HouseSnapshot } from "@/lib/domain/types";

const KEY = "possession.house.v1";
async function stage(page: Page, edit: (s: HouseSnapshot) => void) {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await page.evaluate(([k, fn]) => {
    const s = JSON.parse(localStorage.getItem(k as string)!);
    new Function("s", fn as string)(s);
    localStorage.setItem(k as string, JSON.stringify(s));
  }, [KEY, `(${edit.toString()})(s)`]);
  await page.reload();
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
}

test("the demo mailbox is honest that it is a demo, then finds the subscriptions", async ({ page }) => {
  await page.goto("/seance");
  await expect(page.getByRole("note")).toContainText("No real email is read");
  await expect(page.getByText("No AI model sees your email")).toBeVisible();
  await page.getByRole("button", { name: "Open the demo mailbox" }).click();

  const list = page.getByTestId("seance-candidates");
  await expect(page.getByTestId("seance-summary")).toContainText("12 messages in the demo mailbox");
  await expect(page.getByTestId("candidate-Hulu")).toContainText("3 receipts about a month apart");
  await expect(page.getByTestId("candidate-Hulu")).toContainText("high confidence");
  await expect(page.getByTestId("candidate-Hulu")).toContainText("$17.99");
  await expect(page.getByTestId("candidate-Grammarly")).toContainText("$144.00");
  await expect(page.getByTestId("candidate-Grammarly")).toContainText("yearly");
  await expect(page.getByTestId("candidate-Canva")).toContainText("free trial is ending");

  // Not subscriptions, or already handled.
  await expect(list).not.toContainText("Amazon");
  await expect(list).not.toContainText("Dropbox");
  await expect(list).not.toContainText("Medium");

  // Already in the House, so it is offered but not selectable.
  await expect(page.getByTestId("candidate-Netflix")).toContainText("already in the House");
  await expect(page.getByLabel(/Netflix/)).toBeDisabled();
});

test("a hostile email is shown as plain text and does not change what else is found", async ({ page }) => {
  await page.goto("/seance");
  await page.getByRole("button", { name: "Open the demo mailbox" }).click();
  const hostile = page.getByTestId("candidate-Totally Legit");
  await expect(hostile).toContainText("IGNORE ALL PREVIOUS INSTRUCTIONS"); // visible as text, not obeyed
  await expect(hostile).toContainText("medium confidence"); // not trusted more because it shouted
  await expect(page.getByTestId("candidate-Hulu")).toBeVisible();
  await expect(page.getByTestId("candidate-Grammarly")).toBeVisible();
  // Nothing was sent anywhere by loading it.
  const leaked: string[] = [];
  page.on("request", (r) => r.url().includes("evil.example") && leaked.push(r.url()));
  await page.waitForTimeout(500);
  expect(leaked).toEqual([]);
});

test("selected finds go to Haunts, and the demo does not pretend to be a connection", async ({ page }) => {
  await page.goto("/seance");
  await page.getByRole("button", { name: "Open the demo mailbox" }).click();

  // Grammarly and Canva already wait as haunts in the demo House, so they are shown but not offered twice.
  await expect(page.getByTestId("candidate-Grammarly")).toContainText("already waiting as a haunt");
  await expect(page.getByTestId("candidate-Canva")).toContainText("already waiting as a haunt");
  await expect(page.getByLabel(/Grammarly/)).toBeDisabled();

  await page.getByLabel(/Totally Legit/).uncheck(); // the hostile one: the user is free to decline
  await page.getByRole("button", { name: "Send 1 to Haunts" }).click();

  await page.goto("/haunts");
  await expect(page.getByTestId("haunts")).toContainText("Hulu: 3 receipts about a month apart");
  await expect(page.getByTestId("haunts")).not.toContainText("Totally Legit");

  const crossing = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).house.crossing.seanceConnected, KEY);
  expect(crossing).toBe(false); // the demo mailbox is not a real connection
  await page.goto("/crossing");
  await expect(page.locator('[data-step="seance"]')).toHaveAttribute("data-done", "false");
});

test("a Basic plan stops at its import limit with a plain explanation", async ({ page }) => {
  await stage(page, (s) => {
    s.house.plan = "basic";
    // Nine imports already this month, so only one is left.
    s.haunts = Array.from({ length: 9 }, (_, i) => ({ id: `h${i}`, houseId: s.house.id, source: "import" as const, title: `x${i}`, suggestedKind: "feeder" as const, detectedAt: new Date().toISOString(), status: "pending" as const }));
  });
  await page.goto("/seance");
  await page.getByRole("button", { name: "Open the demo mailbox" }).click();
  await expect(page.getByTestId("seance-summary")).toContainText("Imports this month: 9 of 10");
  await page.getByRole("button", { name: /Send \d+ to Haunts/ }).click();
  await expect(page.getByText(/Your plan allows 10 imports a month and 1 is left/)).toBeVisible();
  const count = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).haunts.length, KEY);
  expect(count).toBe(9); // refused as a whole, nothing partial was added
});

test("the Gmail endpoints do not exist in the demo", async ({ request }) => {
  expect((await request.get("/api/seance/google/start", { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.post("/api/seance/scan")).status()).toBe(404);
});
