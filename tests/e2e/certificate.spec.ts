import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("a defeated feeder has a death certificate: an image to download and a link anyone can open", async ({ page, browser }) => {
  await page.goto("/graveyard");
  await page.getByTestId("certificate-feeder_dropbox").click();

  const dialog = page.getByTestId("certificate-dialog");
  await expect(dialog.getByTestId("certificate-name")).toHaveText("Dropbox Plus");
  await expect(dialog.getByTestId("certificate-cause")).toHaveText("Starvation. Unused for 13 months.");
  await expect(dialog).toContainText("$143.88 a year");

  const download = page.waitForEvent("download");
  await dialog.getByTestId("certificate-download").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("death-certificate-dropbox-plus.png");
  const png = readFileSync((await file.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(png.length).toBeGreaterThan(50_000); // a real 2400 × 1600 image, not an empty canvas

  const href = await dialog.getByTestId("certificate-open").getAttribute("href");
  expect(href).toMatch(/\/certificate\?d=[A-Za-z0-9_-]+$/);

  // A friend with no House at all opens the link.
  const stranger = await browser.newContext();
  const other = await stranger.newPage();
  await other.goto(href!);
  await expect(other.getByTestId("certificate-name")).toHaveText("Dropbox Plus");
  await expect(other.getByText("Here lies a subscription")).toBeVisible();
  expect(await other.evaluate(() => localStorage.getItem("possession.house.v1"))).toBeNull(); // no House was created for them

  await other.goto("/certificate?d=broken");
  await expect(other.getByRole("heading", { name: "This certificate could not be read" })).toBeVisible();
  await stranger.close();
});

test("exorcising a feeder offers its death certificate right away", async ({ page }) => {
  await page.goto("/dungeon/rites");
  const rite = page.getByTestId("rite:exorcise:feeder_adobe");
  await rite.getByRole("button", { name: "Approve" }).click();
  await rite.getByRole("button", { name: "Prepare the packet" }).click();
  await rite.getByRole("button", { name: "Execute exorcism" }).click();
  await page.getByRole("button", { name: "Yes, exorcise it" }).click();
  await page.getByRole("button", { name: "Death certificate" }).click();
  await expect(page.getByTestId("certificate-dialog").getByTestId("certificate-name")).toHaveText("Adobe Creative Cloud");
});
