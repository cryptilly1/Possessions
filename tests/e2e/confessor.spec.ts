import { expect, test } from "@playwright/test";

const open = async (page: import("@playwright/test").Page) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await page.getByRole("button", { name: "Confess" }).click();
  await expect(page.getByRole("region", { name: "The Confessor" })).toBeVisible();
};
const log = (page: import("@playwright/test").Page) => page.getByTestId("confessor-log");

test("suggested intents answer from the engine and point to the next step", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "What's draining me this month?" }).click();
  await expect(log(page)).toContainText("$50.96 / month");
  await expect(log(page).getByRole("link", { name: /Open the Feeding Room/ })).toBeVisible();

  await page.getByLabel("Message the Confessor").fill("What can I exorcise?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(log(page)).toContainText("Adobe Creative Cloud: SAFE TO EXORCISE");

  await log(page).getByRole("link", { name: /Review the rites/ }).click();
  await expect(page).toHaveURL(/\/dungeon\/rites/);
});

test("nothing is saved until the human confirms", async ({ page }) => {
  await open(page);
  await page.getByLabel("Message the Confessor").fill("I just bought a Dell XPS 13");
  await page.getByRole("button", { name: "Send" }).click();

  const card = page.getByTestId("proposal-card");
  await expect(card).toContainText("Dell XPS 13");
  await expect(card).toContainText("Nothing saved yet");

  // Not in the House yet.
  await page.goto("/wards");
  await expect(page.getByText("Dell XPS 13")).toHaveCount(0);
});

test("confirming saves it, and offers a ritual", async ({ page }) => {
  await open(page);
  await page.getByLabel("Message the Confessor").fill("I subscribed to Hulu for 8.99 a month");
  await page.getByRole("button", { name: "Send" }).click();
  const card = page.getByTestId("proposal-card");
  await expect(card).toContainText("Hulu");
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card).toContainText("Saved to the House");
  await expect(card).toContainText("Set a ritual");
  await card.getByRole("button", { name: "3 days" }).click();
  await expect(card).toContainText("Ritual set for 3 days before");

  await page.getByRole("button", { name: "Close the Confessor" }).click();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$59.95");
  await expect(page.getByTestId("possessions").getByText("Hulu")).toBeVisible();
});

test("declining leaves the House untouched", async ({ page }) => {
  await open(page);
  await page.getByLabel("Message the Confessor").fill("I subscribed to Hulu for 8.99 a month");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByTestId("proposal-card").getByRole("button", { name: "Not now" }).click();
  await expect(page.getByTestId("proposal-card")).toContainText("Nothing was saved");
  await page.getByRole("button", { name: "Close the Confessor" }).click();
  await expect(page.getByTestId("monthly-drain")).toHaveText("$50.96");
});

test("Ask the Confessor from an alert opens it with the question answered", async ({ page }) => {
  await page.goto("/dungeon");
  const alert = page.getByTestId("alert-ward:ward_macbook");
  await alert.getByRole("button", { name: "Ask the Confessor" }).click();
  // Inside the Dungeon the Confessor is an embedded sheet, not the dock.
  await expect(page.getByRole("dialog").getByRole("region", { name: "The Confessor" })).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("Warranty expires in 18 days.");
  await expect(page.getByTestId("confessor-dock")).toHaveCount(0);
});

test("entering the Dungeon closes the dock", async ({ page }) => {
  await open(page);
  await page.getByRole("banner").getByRole("link", { name: /Enter the Dungeon/ }).click();
  await expect(page.getByRole("heading", { name: "The Dungeon" })).toBeVisible();
  await expect(page.getByTestId("confessor-dock")).toHaveCount(0);
});

test("turning AI privacy off makes the Confessor refuse", async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await page.evaluate(() => {
    const key = "possession.house.v1";
    const s = JSON.parse(localStorage.getItem(key)!);
    s.house.settings.aiPrivacy.categories = ["wards", "dungeon"];
    localStorage.setItem(key, JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole("button", { name: "Confess" }).click();
  await page.getByRole("button", { name: "What can I exorcise?" }).click();
  await expect(log(page)).toContainText("closed to me");
  await expect(log(page)).not.toContainText("Adobe");
});
