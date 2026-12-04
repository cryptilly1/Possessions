import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByRole("heading", { name: "The House" })).toBeVisible();
});

test("shell renders with persistent chrome", async ({ page }) => {
  await expect(page.getByRole("banner").getByRole("link", { name: /Enter the Dungeon/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confess" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Quick Summon/ })).toBeVisible();
  await expect(page.getByLabel("Main").getByRole("link", { name: "Feeders" })).toBeVisible();
});

test("shows the demo story numbers", async ({ page }) => {
  await expect(page.getByTestId("monthly-drain")).toHaveText("$90.96");
  await expect(page.getByTestId("possessions").getByText("Adobe Creative Cloud")).toBeVisible();
  await expect(page.getByText("Something moves", { exact: true })).toBeVisible();
});

test("summoning a feeder updates the House and the drain", async ({ page }) => {
  await page.getByRole("button", { name: /Quick Summon/ }).click();
  await page.getByRole("button", { name: /^Feeder/ }).click();
  await page.getByRole("button", { name: "Streaming" }).click();
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByLabel("Name").fill("Crunchy Roll");
  await page.getByLabel(/Cost/).fill("8.00");
  await page.getByRole("button", { name: "Summon", exact: true }).click();

  await expect(page.getByTestId("possessions").getByText("Crunchy Roll")).toBeVisible();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$98.96");
});

test("quick summon explains invalid input", async ({ page }) => {
  await page.getByRole("button", { name: /Quick Summon/ }).click();
  await page.getByRole("button", { name: /^Feeder/ }).click();
  await page.getByRole("button", { name: "Other" }).click();
  await page.getByRole("button", { name: "Summon", exact: true }).click();
  await expect(page.getByText("Give it a name.")).toBeVisible();
  await expect(page.getByText("Enter what it costs")).toBeVisible();
});

test("search filters possessions and edits persist across reload", async ({ page }) => {
  await page.getByLabel("Search possessions").fill("macbook");
  const list = page.getByTestId("possessions");
  await expect(list.getByText('MacBook Pro 14"')).toBeVisible();
  await expect(list.getByText("Netflix")).toHaveCount(0);

  await page.getByLabel("Search possessions").fill("");
  await page.getByRole("button", { name: "Edit Spotify Premium" }).click();
  await page.getByLabel(/Cost/).fill("11.99");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$92.96");

  await page.reload();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$92.96");
});

test("reset demo restores the story", async ({ page }) => {
  await page.getByRole("button", { name: "Delete Netflix" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$77.97");
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$90.96");
});
