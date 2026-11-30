import { expect, test, type Page } from "@playwright/test";

const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!));

test("a recall becomes a claim packet, is filed, pays out, lifts the curse, and the money shows in the Graveyard", async ({ page }) => {
  await page.goto("/curses");
  await page.getByTestId("claim-curse_24122_ward_toshiba").click();

  const packet = page.getByTestId("claim-packet");
  await expect(packet).toContainText("The claim packet: Toshiba Satellite laptop");
  await expect(packet.getByTestId("claim-lines")).toContainText("CPSC #24122");
  await expect(packet.getByTestId("claim-lines")).toContainText("PA1750-04");
  await expect(packet.getByTestId("claim-gaps")).toContainText("A receipt or photo of the label");
  await expect(packet.getByRole("link", { name: /Official recall notice/ })).toHaveAttribute("href", /cpsc\.gov/);

  const download = page.waitForEvent("download");
  await packet.getByTestId("claim-download").click();
  expect((await download).suggestedFilename()).toBe("claim-toshiba-satellite-laptop.txt");

  await packet.getByLabel("Case number").fill("DYN-55102");
  await packet.getByTestId("claim-file").click();
  await expect(packet.getByTestId("claim-status")).toHaveText("filed");
  await expect(packet).toContainText("case DYN-55102. Waiting for them.");

  await packet.getByRole("button", { name: "Replacement", exact: true }).click();
  await packet.getByLabel("What it was worth").fill("49.99");
  await packet.getByTestId("claim-record").click();
  await expect(packet.getByTestId("claim-paid")).toContainText("a replacement worth $49.99");
  await expect(page.getByText("$49.99 came back")).toBeVisible();

  const s = await state(page);
  const rite = s.rites.find((r: { id: string }) => r.id === "rite:claim_prep:curse_24122_ward_toshiba");
  expect(rite).toMatchObject({ status: "done", claim: { status: "paid", reference: "DYN-55102", outcome: "replacement", amountMinor: 4999 } });
  expect(s.curses[0].status).toBe("resolved");

  await page.keyboard.press("Escape");
  await page.goto("/graveyard");
  await expect(page.getByTestId("claims-total")).toHaveText("$49.99");
  await expect(page.getByTestId("claims-total-card")).toContainText("from 1 claim");
});

test("a ward's warranty claim opens from its details, already filled from the House", async ({ page }) => {
  await page.goto("/house");
  await page.getByRole("button", { name: 'View details for MacBook Pro 14"' }).click();
  await page.getByTestId("details-drawer").getByTestId("drawer-actions").click();
  await page.getByRole("menuitem", { name: "Prepare a claim" }).click();

  const packet = page.getByTestId("claim-packet");
  await expect(packet).toContainText("Warranty claim");
  await expect(packet.getByTestId("claim-lines")).toContainText("C02ZX1ABCD12");
  await expect(packet.getByTestId("claim-lines")).toContainText("AppleCare+");
  await expect(packet).toContainText("MacBook Pro purchase receipt");
  await expect(packet.getByTestId("claim-gaps")).toHaveCount(0);

  // "They said no" is recorded and closes the rite, with nothing counted as money back.
  await packet.getByRole("button", { name: "They said no" }).click();
  await expect(packet).toContainText("Denied.");
  const s = await state(page);
  const rite = s.rites.find((r: { possessionId?: string; claim?: unknown }) => r.possessionId === "ward_macbook" && r.claim);
  expect(rite).toMatchObject({ status: "rejected", claim: { status: "denied", kind: "warranty" } });
});
