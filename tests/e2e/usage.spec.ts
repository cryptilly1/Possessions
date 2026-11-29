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
const forgetConfirmation = (s: HouseSnapshot) => {
  const adobe = s.possessions.find((p) => p.id === "feeder_adobe");
  if (adobe?.kind === "feeder") delete adobe.usageAttestedAt;
  s.rites = []; // let the engine decide again whether a rite is warranted
};

test("the demo says who confirmed Adobe is unused, so the verdict is earned", async ({ page }) => {
  await page.goto("/dungeon?room=feeding");
  const adobe = page.getByTestId("investigation-feeder_adobe");
  await expect(adobe.getByTestId("verdict-headline")).toHaveText("VERDICT: SAFE TO EXORCISE");
  await expect(adobe).toContainText(/You confirmed on .* that you have not used it/);
});

test("when it cannot tell, the House asks instead of calling the feeder wasteful", async ({ page }) => {
  await stage(page, forgetConfirmation);
  await page.goto("/dungeon?room=feeding");
  const adobe = page.getByTestId("investigation-feeder_adobe");
  await expect(adobe.getByTestId("verdict-headline")).toHaveText("VERDICT: CAN'T TELL IF YOU USE IT");
  await expect(adobe).toContainText("cannot see your desktop app");
  await expect(adobe).not.toContainText("SAFE TO EXORCISE");
  await expect(adobe.getByRole("group", { name: /Do you still use Adobe Creative Cloud/ })).toBeVisible();

  // No exorcism is on the board for something it cannot judge.
  await page.goto("/dungeon/rites");
  await expect(page.getByTestId("rite:exorcise:feeder_adobe")).toHaveCount(0);

  // And the alert is a quiet question, not a savings alarm.
  await page.goto("/dungeon");
  await expect(page.getByTestId("alert-usage:feeder_adobe")).toContainText("CAN'T TELL IF YOU USE ADOBE CREATIVE CLOUD");
  await expect(page.getByTestId("alert-exorcise:feeder_adobe")).toHaveCount(0);
});

test("'I haven't touched it' unlocks the verdict and the rite", async ({ page }) => {
  await stage(page, forgetConfirmation);
  await page.goto("/dungeon?room=feeding");
  await page.getByTestId("usage-question-feeder_adobe").getByRole("button", { name: /haven't touched it/ }).click();
  const adobe = page.getByTestId("investigation-feeder_adobe");
  await expect(adobe.getByTestId("verdict-headline")).toHaveText("VERDICT: SAFE TO EXORCISE");
  await expect(adobe).toContainText("You confirmed on");
  await page.goto("/dungeon/rites");
  await expect(page.getByTestId("rite:exorcise:feeder_adobe")).toBeVisible();
});

test("'I still use it' clears the question and keeps the feeder alive", async ({ page }) => {
  await stage(page, forgetConfirmation);
  await page.goto("/feeders");
  const card = page.locator("#feeder_adobe");
  await expect(card).toContainText("CAN'T TELL IF YOU USE IT");
  await card.getByRole("button", { name: "I still use it" }).click();
  await expect(card).not.toContainText("CAN'T TELL");
  await expect(card).toContainText("and in use");
  await page.goto("/dungeon");
  await expect(page.getByTestId("alert-usage:feeder_adobe")).toHaveCount(0);
  await expect(page.getByTestId("alert-exorcise:feeder_adobe")).toHaveCount(0);
});

test("a feeder with no recorded use is 'can't tell', never 'dormant'", async ({ page }) => {
  await page.goto("/house");
  await page.getByRole("banner").getByRole("button", { name: /Quick Summon/ }).click();
  await page.getByRole("button", { name: /^Feeder/ }).click();
  await page.getByRole("button", { name: "Other" }).click();
  await page.getByLabel("Name").fill("Kiro Pro");
  await page.getByLabel(/Cost/).fill("20");
  const started = new Date(Date.now() - 150 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel("Started feeding").fill(started);
  await expect(page.getByText("Where do you use it?")).toBeVisible();
  await page.getByLabel("Desktop app").check();
  await page.getByRole("button", { name: "Summon", exact: true }).click();

  await page.goto("/feeders");
  const card = page.getByRole("heading", { name: "Kiro Pro" }).locator("xpath=ancestor::li");
  await expect(card).toContainText("CAN'T TELL IF YOU USE IT");
  await expect(card).not.toContainText("DORMANT BUT ALIVE");
  await expect(card.getByRole("button", { name: "I haven't touched it" })).toBeVisible();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).possessions[0].usageChannels, KEY);
  expect(saved).toEqual(["desktop"]);
});

test("the Confessor tells you it cannot judge, and does not recommend cancelling", async ({ page }) => {
  await stage(page, forgetConfirmation);
  await page.goto("/house");
  await page.getByRole("banner").getByRole("button", { name: "Confess" }).click();
  await page.getByRole("button", { name: "What can I exorcise?" }).click();
  const log = page.getByTestId("confessor-log");
  await expect(log).toContainText("CAN'T TELL IF YOU USE IT");
  await expect(log).not.toContainText("SAFE TO EXORCISE");
});
