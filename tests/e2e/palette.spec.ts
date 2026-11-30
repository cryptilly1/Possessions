import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
});

test("the header Search button opens the palette and navigates", async ({ page }) => {
  await page.getByRole("button", { name: /search the house/i }).first().click();
  const dialog = page.getByRole("dialog", { name: /search the house/i });
  await expect(dialog).toBeVisible();
  await dialog.getByPlaceholder(/speak a name/i).fill("wards");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/wards$/);
  await expect(dialog).toBeHidden();
});

test("Ctrl+K opens the palette, finds a seeded possession, and Escape closes it", async ({ page }) => {
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: /search the house/i });
  await expect(dialog).toBeVisible();
  const first = dialog.getByRole("option").filter({ hasText: /Feeder$/ }).first();
  await expect(first).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("the palette can start an action", async ({ page }) => {
  await page.keyboard.press("Control+k");
  await page.getByRole("option", { name: /summon a possession/i }).click();
  await expect(page.getByRole("dialog", { name: /search the house/i })).toBeHidden();
  await expect(page.getByRole("dialog").first()).toBeVisible();
});
