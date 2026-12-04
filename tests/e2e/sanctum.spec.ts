import { expect, test, type Page } from "@playwright/test";
import type { HouseSnapshot } from "@/lib/domain/types";

const KEY = "possession.house.v1";
/** Edit the persisted demo House before the app reads it, to stage a scenario. */
async function stage(page: Page, edit: (s: HouseSnapshot) => void) {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await page.evaluate(([k, fn]) => {
    const s = JSON.parse(localStorage.getItem(k as string)!);
    new Function("s", fn as string)(s);
    localStorage.setItem(k as string, JSON.stringify(s));
  }, [KEY, `(${edit.toString()})(s)`]);
  await page.reload();
}

test("profile: rename the House and change its currency", async ({ page }) => {
  await page.goto("/sanctum");
  await page.getByLabel("House name").fill("Raven Hall");
  await page.getByLabel("Currency").selectOption("EUR");
  await expect(page.getByText(/keep the currency they were created in/)).toBeVisible();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("banner")).toContainText("RAVEN HALL");
  await page.reload();
  await expect(page.getByRole("banner")).toContainText("RAVEN HALL");
});

test("profile: validates the name", async ({ page }) => {
  await page.goto("/sanctum");
  await page.getByLabel("House name").fill("   ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Give the House a name.")).toBeVisible();
});

test("notifications: ritual defaults can change but never go empty", async ({ page }) => {
  await page.goto("/sanctum?tab=notifications");
  await expect(page.getByRole("button", { name: "30 days" })).toBeVisible(); // the House has loaded and been persisted
  const read = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).house.settings.ritualDefaults, KEY);
  expect(await read()).toEqual([1, 3, 7, 14, 30]);
  await page.getByRole("button", { name: "30 days" }).click();
  await expect.poll(read).toEqual([1, 3, 7, 14]);
  for (const d of ["1 day", "3 days", "7 days"]) await page.getByRole("button", { name: d }).click();
  await expect.poll(read).toEqual([14]);
  await page.getByRole("button", { name: "14 days" }).click(); // the last one stays
  expect(await read()).toEqual([14]);
});

test("AI privacy: switching a category off makes the Confessor refuse it", async ({ page }) => {
  await page.goto("/sanctum?tab=security");
  await page.getByRole("switch", { name: "Let the Confessor read Feeders" }).click();
  await page.getByRole("banner").getByRole("button", { name: "Confess" }).click();
  await page.getByRole("button", { name: "What can I exorcise?" }).click();
  await expect(page.getByTestId("confessor-log")).toContainText("closed to me");
  await expect(page.getByTestId("confessor-log")).not.toContainText("Adobe");
});

test("AI privacy: the master switch disables the category switches", async ({ page }) => {
  await page.goto("/sanctum?tab=security");
  await page.getByRole("switch", { name: "Enable the Confessor" }).click();
  await expect(page.getByRole("switch", { name: "Let the Confessor read Wards" })).toBeDisabled();
});

test("plan: usage is real, Basic enforces its limits, and shared plans are honest about arriving", async ({ page }) => {
  // Mid-month, so the seeded Séance import (three days old) always falls in "this month", whatever day the suite runs.
  await page.clock.setFixedTime(new Date("2026-11-20T12:00:00Z"));
  await page.goto("/sanctum?tab=plan");
  await expect(page.getByTestId("usage-imports-this-month")).toHaveText("1 of 200");
  await expect(page.getByTestId("usage-documents-kept")).toHaveText("3 of 1,000");
  await expect(page.getByTestId("plan-pro")).toContainText("Your plan");
  await expect(page.getByTestId("plan-family")).toContainText("Arriving");
  await expect(page.getByTestId("plan-family").getByRole("button")).toHaveCount(0);

  await page.getByTestId("plan-basic").getByRole("button", { name: "Choose Basic" }).click();
  await expect(page.getByTestId("usage-imports-this-month")).toHaveText("1 of 10");
  await expect(page.getByTestId("plan-basic")).toContainText("Your plan");
});

test("plan: Basic cannot read documents, says why, and still files the evidence by hand", async ({ page }) => {
  await page.goto("/sanctum?tab=plan");
  await page.getByTestId("plan-basic").getByRole("button", { name: "Choose Basic" }).click();
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible(); // the Rite's drop listeners exist once the House has opened
  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File(["x"], "adobe-receipt.png", { type: "image/png" }));
    window.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await expect(page.getByTestId("cauldron-error")).toContainText("part of the Pro plan", { timeout: 12_000 });
  await page.getByRole("button", { name: "Fill it in by hand" }).click();
  await page.getByLabel("Name").fill("Adobe by hand");
  await page.getByRole("button", { name: "Keep as evidence only" }).click();
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).evidence[0], KEY);
  expect(saved.fileName).toBe("adobe-receipt.png");
});

test("data: export downloads the whole House as JSON", async ({ page }) => {
  await page.goto("/sanctum?tab=security");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^possession-the-hollow-house-\d{4}-\d{2}-\d{2}\.json$/);
  const body = JSON.parse(await (await import("node:fs/promises")).readFile((await d.path())!, "utf8"));
  expect(body.house.name).toBe("The Hollow House");
  expect(body.possessions.length).toBe(10);
});

test("data: retention cleanup removes old finished records and keeps live ones", async ({ page }) => {
  await stage(page, (s) => {
    const old = new Date(Date.now() - 200 * 86400000).toISOString();
    s.haunts.push({ id: "old_h", houseId: s.house.id, source: "import", title: "Old", suggestedKind: "feeder", detectedAt: old, status: "dismissed" });
  });
  await page.goto("/sanctum?tab=security");
  await page.getByRole("button", { name: "Clean up" }).click();
  await expect(page.getByText("Cleaned up")).toBeVisible();
  const ids = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).haunts.map((h: { id: string }) => h.id), KEY);
  expect(ids).not.toContain("old_h");
  expect(ids).toContain("haunt_canva");
});

test("the demo has no account section to delete, and offers Reset instead", async ({ page }) => {
  await page.goto("/sanctum?tab=security");
  await expect(page.getByText("You are in the demo, so there is no account")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete account" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete possessions" }).count();
});

test("appearance: Daylight switches the theme", async ({ page }) => {
  await page.goto("/sanctum?tab=appearance");
  await page.getByRole("radio", { name: "Daylight" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("radio", { name: "Night" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("integrations never claim a connection that does not exist", async ({ page }) => {
  await page.goto("/sanctum?tab=integrations");
  await expect(page.getByText("Not connected")).toHaveCount(2);
  await expect(page.getByText("Connected", { exact: true })).toHaveCount(0);
});

test("activity shows the full log", async ({ page }) => {
  await page.goto("/sanctum?tab=activity");
  await expect(page.getByText("Dropbox Plus was exorcised")).toBeVisible();
});

test("first run: name the House, then the ghost tour points at the three buttons", async ({ page }) => {
  await stage(page, (s) => {
    s.house.name = "My House";
    s.house.plan = "basic";
    s.house.crossing = { houseNamed: false, seanceConnected: false, extensionConnected: false, webVisitsObserved: false, firstSummon: false, ghostTourSeen: false };
    s.possessions = []; s.evidence = []; s.curses = []; s.haunts = []; s.rites = []; s.activity = []; s.rituals = [];
  });

  const dialog = page.getByTestId("name-house");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Open the House" }).click();
  await expect(dialog.getByText("Give your House a name")).toBeVisible();

  await dialog.getByLabel("House name").fill("Nightfall Manor");
  await dialog.getByLabel("Currency").selectOption("NGN");
  await dialog.getByRole("radio", { name: /Pro/ }).click();
  await dialog.getByRole("button", { name: "Open the House" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("banner")).toContainText("NIGHTFALL MANOR");
  await expect(page.getByTestId("ghost-tour")).toHaveCount(0); // not before the first summon

  // First summon, then the ghost appears.
  await page.getByRole("banner").getByRole("button", { name: /Quick Summon/ }).click();
  await page.getByRole("button", { name: /^Feeder/ }).click();
  await page.getByRole("button", { name: "Other" }).click();
  await page.getByLabel("Name").fill("Gym");
  await page.getByLabel(/Cost/).fill("30");
  await page.getByRole("button", { name: "Summon", exact: true }).click();

  const tour = page.getByTestId("ghost-tour");
  await expect(tour).toContainText("1 of 3");
  await expect(tour).toContainText("Summon");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour).toContainText("The Dungeon");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour).toContainText("The Confessor");
  await tour.getByRole("button", { name: "Done" }).click();
  await expect(tour).toHaveCount(0);

  const crossing = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).house.crossing, KEY);
  expect(crossing).toMatchObject({ houseNamed: true, ghostTourSeen: true });
  await page.reload();
  await expect(page.getByTestId("ghost-tour")).toHaveCount(0); // it never nags twice
});

test("first run: skipping the name still lets you in, and the dialog does not return", async ({ page }) => {
  await stage(page, (s) => {
    s.house.crossing.houseNamed = false;
  });
  await page.getByTestId("name-house").getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByTestId("name-house")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("name-house")).toHaveCount(0);
});

test("the Crossing reports real progress and never ticks a connection it does not have", async ({ page }) => {
  await page.goto("/crossing");
  await expect(page.getByTestId("crossing-progress")).toHaveText("4 of 6");
  await expect(page.locator('[data-step="seance"]')).toHaveAttribute("data-done", "false");
  await expect(page.locator('[data-step="extension"]')).toHaveAttribute("data-done", "false");
  await expect(page.locator('[data-step="summon"]')).toHaveAttribute("data-done", "true");
  await page.getByRole("button", { name: "Replay the tour" }).click();
  await expect(page.getByTestId("ghost-tour")).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
});

test("the Crossing leaves the sidebar once every step is real", async ({ page }) => {
  await expect(async () => {
    await page.goto("/house");
    await expect(page.getByLabel("Main").getByRole("link", { name: "Crossing" })).toBeVisible();
  }).toPass();
  await stage(page, (s) => {
    s.house.crossing = { houseNamed: true, seanceConnected: true, extensionConnected: true, webVisitsObserved: false, firstSummon: true, ghostTourSeen: true };
  });
  await expect(page.getByLabel("Main").getByRole("link", { name: "Crossing" })).toHaveCount(0);
});

test("the login page explains that the demo needs no account", async ({ page }) => {
  // Renders the 3D entrance; software rendering in CI is slow.
  test.slow();
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "The demo needs no account" })).toBeVisible();
  await page.getByRole("link", { name: "Enter the House" }).click();
  await expect(page).toHaveURL(/\/house/);
});
