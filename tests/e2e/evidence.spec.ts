import { expect, test } from "@playwright/test";

const STATEMENT = `Date,Description,Amount
2026-08-04,NETFLIX.COM 8005551234 CA,-15.49
2026-09-04,NETFLIX.COM 8005551234 CA,-15.49
2026-10-05,NETFLIX.COM 8005551234 CA,-15.49
2026-08-11,HULU 877-8244858,-17.99
2026-09-11,HULU 877-8244858,-17.99
2026-10-11,HULU 877-8244858,-17.99
2026-08-02,WHOLE FOODS #123,-84.20
2026-09-09,WHOLE FOODS #123,-31.77
2026-10-20,WHOLE FOODS #123,-120.05
`;

test("a statement is read in the browser, and its recurring charges become haunts to review", async ({ page }) => {
  await page.goto("/evidence");
  await page.getByTestId("statement-input").setInputFiles({ name: "statement.csv", mimeType: "text/csv", buffer: Buffer.from(STATEMENT) });

  const list = page.getByTestId("statement-candidates");
  await expect(list).toContainText("Hulu");
  await expect(list).toContainText("$17.99");
  await expect(list).not.toContainText("Whole Foods");
  // Netflix already lives in the House, so it is not offered again.
  await expect(list.getByLabel(/Netflix/)).toBeDisabled();
  await expect(list).toContainText("already in the House");

  await page.getByRole("button", { name: /Send 1 to Haunts/ }).click();
  await page.goto("/haunts");
  const hulu = page.getByTestId("haunts").getByText("Hulu: 3 charges found");
  await expect(hulu).toBeVisible();

  // Welcoming it opens a prefilled form. Nothing is added until it is confirmed.
  await page.getByTestId("haunts").locator("li", { hasText: "Hulu" }).getByRole("button", { name: "Welcome it" }).click();
  await expect(page.getByLabel("Name")).toHaveValue("Hulu");
  await expect(page.getByLabel(/Cost/)).toHaveValue("17.99");
  await page.getByRole("dialog").getByRole("button", { name: "Welcome it" }).click();

  await page.goto("/feeders");
  await expect(page.getByRole("heading", { name: "Hulu" })).toBeVisible();
});

test("a CSV that cannot be understood says why", async ({ page }) => {
  await page.goto("/evidence");
  await page.getByTestId("statement-input").setInputFiles({ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from("foo,bar\n1,2\n") });
  await expect(page.getByRole("status")).toContainText("Could not find date, description and amount columns");
});

test("haunts can be banished", async ({ page }) => {
  await page.goto("/haunts");
  const canva = page.getByTestId("haunt-haunt_canva");
  await expect(canva).toContainText("Canva Pro checkout");
  await canva.getByRole("button", { name: "Banish" }).click();
  await expect(canva).toHaveCount(0);
  await page.goto("/feeders");
  await expect(page.getByRole("heading", { name: /Canva/ })).toHaveCount(0);
});

test("evidence can be linked to a possession and removed", async ({ page }) => {
  await page.goto("/evidence");
  await expect(page.getByTestId("evidence-list")).toContainText("Adobe Creative Cloud receipt");
  const item = page.getByTestId("evidence-ev_adobe_receipt");
  await expect(item).toContainText("Proof for");
  await expect(item).toContainText("Adobe");

  await item.getByRole("button", { name: /Delete/ }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(item).toHaveCount(0);

  // Without proof the verdict is no longer "safe".
  await page.goto("/dungeon?room=feeding");
  await expect(page.getByTestId("investigation-feeder_adobe").getByTestId("verdict-headline")).toHaveText("VERDICT: INVESTIGATE FIRST");
});
