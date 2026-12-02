import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
});

test("clicking a possession opens its details with the verdict, evidence and the omen", async ({ page }) => {
  await page.getByRole("button", { name: "View details for Adobe Creative Cloud" }).click();
  const drawer = page.getByTestId("details-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Adobe Creative Cloud" })).toBeVisible();
  await expect(drawer.getByTestId("drawer-verdict")).toContainText("SAFE TO EXORCISE");
  await expect(drawer).toContainText(/evidence/i);
  await expect(drawer.getByTestId("drawer-omen")).toHaveAttribute("data-omen", "dire");
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
});

test("a ward shows its coverage, and Edit hands over to Quick Summon", async ({ page }) => {
  await page.goto("/wards");
  const first = page.getByRole("heading", { level: 2 }).getByRole("button").first();
  const name = (await first.textContent())!.trim();
  await first.click();
  const drawer = page.getByTestId("details-drawer");
  await expect(drawer.getByRole("heading", { name })).toBeVisible();
  await expect(drawer).toContainText(/expires/i);
  await drawer.getByTestId("drawer-actions").click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("the palette opens a possession's details", async ({ page }) => {
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder(/speak a name/i).fill("netflix");
  await page.getByRole("option", { name: /netflix/i }).first().click();
  await expect(page.getByTestId("details-drawer").getByRole("heading", { name: "Netflix" })).toBeVisible();
});

test("following the extension link closes the drawer on the way to the extension page", async ({ page }) => {
  await page.getByRole("button", { name: "View details for Adobe Creative Cloud" }).click();
  const drawer = page.getByTestId("details-drawer");
  await drawer.getByTestId("drawer-extension-link").click();
  await expect(page).toHaveURL(/\/extension$/);
  await expect(drawer).toHaveCount(0);
});

test("evidence can be added straight from the drawer's Evidence tab", async ({ page }) => {
  await page.getByRole("button", { name: "View details for Adobe Creative Cloud" }).click();
  const drawer = page.getByTestId("details-drawer");
  await drawer.getByRole("tab", { name: /Evidence/ }).click();
  await drawer.getByTestId("drawer-evidence-file").setInputFiles({ name: "adobe-invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
  await expect(page.getByText("Evidence filed")).toBeVisible();
  await expect(drawer.getByTestId("drawer-evidence")).toContainText("Adobe Creative Cloud: adobe-invoice");
  await expect(drawer.getByTestId("drawer-evidence")).toContainText("adobe-invoice.pdf");
});
