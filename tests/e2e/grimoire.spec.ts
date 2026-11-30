import { expect, test } from "@playwright/test";

test("the Grimoire lists the way out for each vendor, searches, and knows what lives in your House", async ({ page }) => {
  await page.goto("/grimoire");
  await expect(page.getByRole("heading", { name: "The Grimoire" })).toBeVisible();

  const adobe = page.getByTestId("grimoire-adobe-creative-cloud");
  await expect(adobe).toContainText("In your House");
  await expect(adobe.getByLabel("Leaving: 4 of 5, hard")).toBeVisible();
  await expect(adobe).toContainText("Roach motel");
  await expect(adobe.getByRole("link", { name: "ftc.gov" })).toHaveAttribute("href", /^https:\/\/www\.ftc\.gov\//);

  await page.getByLabel("Search the Grimoire").fill("hbo");
  await expect(page.getByTestId("grimoire-list").locator("[data-testid^=grimoire-]")).toHaveCount(1);
  await expect(page.getByTestId("grimoire-max")).toBeVisible();

  await page.getByLabel("Search the Grimoire").fill("");
  await page.getByRole("button", { name: /In my House/ }).click();
  await expect(page.getByTestId("grimoire-netflix")).toBeVisible();
  await expect(page.getByTestId("grimoire-hulu")).toHaveCount(0);

  // Sending the Exorcist from here opens the same human-gated dialog.
  await page.getByTestId("grimoire-adobe-creative-cloud").getByRole("button", { name: "Send the Exorcist" }).click();
  await expect(page.getByTestId("exorcist-dispatch")).toContainText("Send the Exorcist after Adobe Creative Cloud?");
});

test("the Confessor answers 'how do I cancel' from the Grimoire, with a way to its page", async ({ page }) => {
  await page.goto("/house");
  await page.getByTestId("mini-mirror").click();
  await page.getByLabel("Message the Confessor").fill("How do I cancel Amazon Prime?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Leaving Amazon Prime: 4 of 5 (hard).")).toBeVisible();
  await page.getByRole("link", { name: /Open the Grimoire/ }).click();
  await expect(page).toHaveURL(/\/grimoire\?q=Amazon/);
  await expect(page.getByTestId("grimoire-amazon-prime")).toBeVisible();
});

test("a feeder with no cancel steps of its own shows the Grimoire's way out in its details", async ({ page }) => {
  await page.goto("/house");
  await page.getByRole("button", { name: "View details for Netflix" }).click();
  const drawer = page.getByTestId("details-drawer");
  await expect(drawer).toContainText("The Grimoire rates leaving 1 of 5 (one click).");
  await expect(drawer).toContainText("Press Finish Cancellation");
});
