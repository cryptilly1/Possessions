import { expect, test } from "@playwright/test";

// Automation opens pages without scares so other suites stay calm. `?haunt=1` turns them on.

test("automated sessions get no approach scene and no bats by default", async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.getByTestId("approach")).toHaveCount(0);
  await expect(page.getByTestId("bat")).toHaveCount(0);
});

test("the approach plays the first time the app opens and Skip drops you into the House", async ({ page }) => {
  // Renders the 3D entrance; software rendering in CI is slow.
  test.slow();
  await page.goto("/house?haunt=1");
  const approach = page.getByTestId("approach");
  await expect(approach).toBeVisible();
  await expect(approach).toContainText(/someone left the door open/i);
  await approach.getByRole("button", { name: "Skip" }).click();
  await expect(approach).toBeHidden({ timeout: 15000 });
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-approach", "pending");

  await page.reload();
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.getByTestId("approach")).toHaveCount(0);
});

test("entering walks up to the House, then bats pour out of the door", async ({ page }) => {
  // Renders the 3D entrance; software rendering in CI is slow.
  test.slow();
  await page.goto("/house?haunt=1");
  await expect(page.getByTestId("approach")).toHaveAttribute("data-phase", "gate", { timeout: 30000 });
  await page.getByRole("button", { name: "Enter, if you dare" }).click();
  await expect(page.getByTestId("approach")).toHaveAttribute("data-phase", "walking", { timeout: 30000 });
  // The 3D walk takes about 8 seconds, longer on software rendering in CI.
  await expect(page.getByTestId("bat").first()).toBeVisible({ timeout: 40000 });
  await expect(page.getByTestId("approach")).toBeHidden({ timeout: 8000 });
});

test("Calm turns the approach and the bats off", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("possession:fright", "calm"));
  await page.goto("/house?haunt=1");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.getByTestId("approach")).toHaveCount(0);
});

test("reduced motion turns every scare off", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/house?haunt=1");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.getByTestId("approach")).toHaveCount(0);
});

test("opening the Dungeon for the first time releases bats", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("possession:approach", "1"));
  await page.goto("/house?haunt=1");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await page.getByRole("banner").getByRole("link", { name: /Enter the Dungeon/ }).click();
  await expect(page).toHaveURL(/\/dungeon$/);
  await expect(page.getByTestId("bat").first()).toBeVisible();
});

test("Release the bats fires on demand, and the fright level persists", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("possession:approach", "1"));
  await page.goto("/sanctum?haunt=1");
  await page.getByRole("tab", { name: /appearance/i }).click();
  await page.getByRole("radio", { name: "terrifying" }).click();
  await page.getByRole("button", { name: "Release the bats" }).click();
  await expect(page.getByTestId("bat").first()).toBeVisible();
  await page.reload();
  await page.getByRole("tab", { name: /appearance/i }).click();
  await expect(page.getByRole("radio", { name: "terrifying" })).toHaveAttribute("aria-checked", "true");
});

test("pages carry their own scenery", async ({ page }) => {
  await page.goto("/graveyard");
  await expect(page.getByTestId("scenery-graveyard")).toBeVisible();
  await page.goto("/house");
  await expect(page.getByTestId("scenery-house")).toBeVisible();
  await page.goto("/hexes");
  await expect(page.getByTestId("scenery-curses")).toBeVisible();
});

test("Replay the approach in the Sanctum plays the welcome scene again", async ({ page }) => {
  // Renders the 3D entrance; software rendering in CI is slow.
  test.slow();
  await page.addInitScript(() => localStorage.setItem("possession:approach", "1"));
  await page.goto("/sanctum");
  await page.getByRole("tab", { name: /appearance/i }).click();
  await expect(page.getByTestId("approach")).toHaveCount(0);
  await page.getByRole("button", { name: "Replay the approach" }).click();
  await expect(page.getByTestId("approach")).toBeVisible();
  // Skip it, unless a slow renderer has already finished the walk; either way the scene ends.
  await page.getByTestId("approach").getByRole("button", { name: "Skip" }).click({ timeout: 5000 }).catch(() => undefined);
  await expect(page.getByTestId("approach")).toBeHidden({ timeout: 40000 });
});

test("Scare me: the face comes out of the dark, then the House apologises and gives one clear next step", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("possession:approach", "1"));
  await page.goto("/sanctum?haunt=1");
  await page.getByRole("tab", { name: /appearance/i }).click();
  await page.getByRole("button", { name: "Scare me" }).click();
  const scare = page.getByTestId("jumpscare");
  await expect(scare).toHaveAttribute("data-phase", "face");
  await expect(scare).toHaveAttribute("data-phase", "card", { timeout: 6000 });
  await expect(page.getByRole("alertdialog")).toContainText("Got you.");
  await page.getByRole("button", { name: "Fair enough" }).click();
  await expect(scare).toHaveCount(0);
});

test("reduced motion never gets a jumpscare, even on request", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("possession:approach", "1"));
  await page.goto("/sanctum?haunt=1");
  await page.getByRole("tab", { name: /appearance/i }).click();
  await expect(page.getByRole("button", { name: "Scare me" })).toBeDisabled();
});

test("the header sets the wind's level, and the choice persists", async ({ page }) => {
  await page.goto("/house");
  await page.getByTestId("wind-control").click();
  await page.getByRole("menuitemradio", { name: "Low" }).click();
  await page.reload();
  await expect(page.getByTestId("wind-control")).toHaveAttribute("aria-label", "Wind volume: Low");
});

test("the login page starts at the gate; skipping puts you inside the House with the form", async ({ page }) => {
  // Renders the 3D entrance; software rendering in CI is slow.
  test.slow();
  await page.goto("/login?haunt=1");
  const entrance = page.getByTestId("login-entrance");
  await expect(entrance).toHaveAttribute("data-stage", "gate", { timeout: 30000 });
  await page.getByRole("button", { name: "Skip the walk" }).click();
  await expect(entrance).toHaveAttribute("data-stage", "inside");
  await expect(page.getByRole("heading", { name: /the demo needs no account/i })).toBeVisible();
  // The welcome scene does not make you walk in again.
  await page.goto("/house?haunt=1");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
  await expect(page.getByTestId("approach")).toHaveCount(0);
});
