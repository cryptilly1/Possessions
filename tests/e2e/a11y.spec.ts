import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * Automated accessibility checks (WCAG 2.1 A and AA rules from axe-core) on every page and the main overlays.
 * Automated rules find roughly a third of real problems. Keyboard and screen reader passes are still done by hand.
 */
const PAGES = [
  "/house",
  "/feeders",
  "/wards",
  "/curses",
  "/evidence",
  "/rituals",
  "/graveyard",
  "/dungeon",
  "/dungeon?room=feeding",
  "/dungeon/rites",
  "/haunts",
  "/seance",
  "/grimoire",
  "/extension",
  "/crossing",
  "/sanctum",
  "/demo-store/checkout",
  "/demo-store/account",
  "/demo-store/account/cancel",
];

async function audit(page: Page, include?: string) {
  // The sample store's faint cancel links are the dark patterns it exists to demonstrate, and are marked as such.
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude("[data-dark-pattern]");
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  // A readable failure: rule, impact, and where.
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(report, report.join("\n")).toEqual([]);
}

for (const path of PAGES) {
  test(`no automated accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    await page.waitForTimeout(600); // let entrance animations settle, so contrast is measured at rest
    await audit(page);
  });
}

test("no automated accessibility violations in the open overlays", async ({ page }) => {
  await page.goto("/house");
  await page.getByRole("button", { name: "View details for Adobe Creative Cloud" }).click();
  await expect(page.getByTestId("details-drawer")).toBeVisible();
  await audit(page, "[data-testid=details-drawer]");
  await page.keyboard.press("Escape");

  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: /search the house/i })).toBeVisible();
  await audit(page, "[role=dialog]");
  await page.keyboard.press("Escape");

  await page.getByTestId("mini-mirror").click();
  await expect(page.getByTestId("confessor-dock")).toBeVisible();
  await audit(page, "[data-testid=confessor-dock]");
  await page.keyboard.press("Escape");

  await page.goto("/curses");
  await page.getByTestId("claim-curse_24122_ward_toshiba").click();
  await expect(page.getByTestId("claim-packet")).toBeVisible();
  await audit(page, "[data-testid=claim-packet]");
});

test("the main actions work from the keyboard alone", async ({ page }) => {
  await page.goto("/house");
  // The skip link is the first stop, and it lands on the page content.
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: /skip to/i });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await expect(page.locator("#main")).toBeFocused();

  // The mirror opens and closes from the keyboard.
  await page.keyboard.press("Control+Shift+I");
  await expect(page.getByTestId("confessor-dock")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("confessor-dock")).toBeHidden();
});
