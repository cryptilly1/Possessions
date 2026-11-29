import { expect, test } from "@playwright/test";

/**
 * The demo story spine, in judge mode. Mirrors docs/PRODUCT.md "Demo story spine".
 */

test("scene 1-3: the House moves, the Dungeon investigates, the verdict is safe to exorcise", async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByText("Something moves", { exact: true })).toBeVisible();

  await page.getByRole("banner").getByRole("link", { name: /Enter the Dungeon/ }).click();
  await expect(page.getByRole("heading", { name: "The Dungeon" })).toBeVisible();
  await expect(page.getByTestId("dungeon-vitality")).toBeVisible();

  await page.getByRole("tab", { name: "Feeding Room" }).click();
  await expect(page.getByTestId("feeding-total")).toContainText("$50.96");
  const adobe = page.getByTestId("investigation-feeder_adobe");
  await expect(adobe).toContainText(/unknown feeder detected/i);
  await expect(adobe).toContainText("9 months");
  await expect(adobe.getByTestId("verdict-headline")).toHaveText("VERDICT: SAFE TO EXORCISE");
  await expect(adobe).toContainText("Cancel before");
  await expect(adobe).toContainText("to avoid the next charge.");
});

test("exorcism is human gated end to end and pays out in the Graveyard", async ({ page }) => {
  await page.goto("/dungeon/rites");
  const rite = page.getByTestId("rite:exorcise:feeder_adobe");
  await expect(rite).toBeVisible();

  // Not executable yet: it has to be approved, then prepared.
  await expect(rite.getByRole("button", { name: /Execute exorcism/ })).toHaveCount(0);
  await rite.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByTestId("column-doing").getByTestId("rite:exorcise:feeder_adobe")).toBeVisible();

  await page.getByTestId("rite:exorcise:feeder_adobe").getByRole("button", { name: "Prepare the packet" }).click();
  const review = page.getByTestId("column-review").getByTestId("rite:exorcise:feeder_adobe");
  await expect(review).toContainText("Prepared packet");
  await expect(review).toContainText("Decline the retention discount");

  await review.getByRole("button", { name: /Execute exorcism/ }).click();
  await page.getByRole("button", { name: "Yes, exorcise it" }).click();
  await expect(page.getByTestId("column-done").getByTestId("rite:exorcise:feeder_adobe")).toBeVisible();

  await page.goto("/graveyard");
  await expect(page.getByTestId("grave-feeder_adobe")).toContainText("$239.88");
  await expect(page.getByTestId("graveyard-total")).toHaveText("$383.76"); // Dropbox 143.88 + Adobe 239.88

  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toHaveText("$30.97");
});

test("the agent inbox pauses a rite until the human answers", async ({ page }) => {
  await page.goto("/dungeon/rites");
  const rite = page.getByTestId("rite:renew_prep:ward_macbook");
  await rite.getByRole("button", { name: "Approve" }).click();
  await page.getByTestId("rite:renew_prep:ward_macbook").getByRole("button", { name: "Prepare the packet" }).click();

  const paused = page.getByTestId("rite:renew_prep:ward_macbook");
  await expect(paused.getByRole("group", { name: "Agent inbox" })).toContainText("renew this coverage");
  await expect(paused.getByRole("button", { name: "Prepare the packet" })).toHaveCount(0);

  await paused.getByRole("button", { name: "Renew coverage" }).click();
  await expect(page.getByTestId("column-review").getByTestId("rite:renew_prep:ward_macbook")).toContainText("Serial number: C02ZX1ABCD12");
});

test("scene 4: the ward is weakening with a clear next action", async ({ page }) => {
  await page.goto("/wards");
  const card = page.locator("#ward_macbook");
  await expect(card).toContainText("WARD WEAKENING");
  await expect(card).toContainText("Warranty expires in 18 days.");

  await page.goto("/dungeon");
  const alert = page.getByTestId("alert-ward:ward_macbook");
  await expect(alert).toContainText("WARD WEAKENING");
  await expect(alert.getByRole("link", { name: "Open" })).toBeVisible();
});

test("scene 5: a curse is linked to the exact owned object", async ({ page }) => {
  await page.goto("/curses");
  await expect(page.getByText("Cursed object detected", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Toshiba Satellite laptop" })).toBeVisible();
  await expect(page.getByText(/burn and fire hazards/)).toBeVisible();
  await expect(page.getByRole("link", { name: /Official notice/ })).toHaveAttribute("href", /cpsc\.gov/);
});

test("alerts can be snoozed and dismissed, and Evidence Room shows the proof chain", async ({ page }) => {
  await page.goto("/dungeon");
  const haunts = page.getByTestId("alert-haunts:pending");
  await expect(haunts).toBeVisible();
  await haunts.getByRole("button", { name: /Dismiss/ }).click();
  await expect(haunts).toHaveCount(0);

  await page.getByRole("tab", { name: "Evidence Room" }).click();
  const detail = page.getByTestId("evidence-detail");
  await expect(detail).toContainText('MacBook Pro 14"');
  await expect(detail).toContainText("C02ZX1ABCD12");
  await page.getByRole("button", { name: "Adobe Creative Cloud" }).click();
  await expect(detail).toContainText("Cancel path");
  await expect(detail).toContainText("Adobe Creative Cloud receipt");
});

test("rituals can be snoozed and finished", async ({ page }) => {
  await page.goto("/rituals");
  const first = page.getByTestId(/^ritual-derived:/).first();
  await expect(first).toBeVisible();
  const before = await page.getByTestId(/^ritual-derived:/).count();
  await first.getByRole("button", { name: /^Mark .* done$/ }).click();
  await expect(page.getByTestId(/^ritual-derived:/)).toHaveCount(before - 1);
  await page.getByTestId(/^ritual-derived:/).first().getByRole("button", { name: /Snooze .* for 7 days/ }).click();
  await expect(page.getByTestId(/^ritual-derived:/)).toHaveCount(before - 2);
  await page.getByRole("button", { name: "Board" }).click();
  await expect(page.getByRole("region", { name: "Next 7 days" })).toBeVisible();
});
