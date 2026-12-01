import { expect, test } from "@playwright/test";

/**
 * Nothing on any page may be wider than a phone or a tablet. A page that scrolls sideways is the most common
 * responsive bug, and the easiest to catch automatically. Layout is still checked by eye at each size.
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
  "/dungeon/rites",
  "/haunts",
  "/seance",
  "/grimoire",
  "/extension",
  "/crossing",
  "/sanctum",
  "/demo-store/checkout",
  "/demo-store/account",
];

for (const [label, size] of [
  ["phone", { width: 375, height: 812 }],
  ["tablet", { width: 820, height: 1180 }],
] as const) {
  test.describe(label, () => {
    test.use({ viewport: size });
    for (const path of PAGES) {
      test(`${path} does not scroll sideways`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("main").first()).toBeVisible();
        await page.waitForTimeout(400);
        const wide = await page.evaluate(() => {
          const w = document.documentElement.clientWidth;
          const out: string[] = [];
          for (const el of document.querySelectorAll<HTMLElement>("main *, header *")) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.right <= w + 1) continue;
            // Ignore things inside a deliberately scrolling container, such as a table.
            let p: HTMLElement | null = el.parentElement;
            let clipped = false;
            while (p) {
              const ox = getComputedStyle(p).overflowX;
              if ((ox === "auto" || ox === "scroll" || ox === "hidden" || ox === "clip") && p.getBoundingClientRect().right <= w + 1) {
                clipped = true;
                break;
              }
              p = p.parentElement;
            }
            if (!clipped) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} right=${Math.round(r.right)}`);
          }
          return { w, scroll: document.documentElement.scrollWidth, out: out.slice(0, 6) };
        });
        expect(wide.out, `${path} at ${wide.w}px:\n${wide.out.join("\n")}`).toEqual([]);
        expect(wide.scroll).toBeLessThanOrEqual(wide.w);
      });
    }
  });
}
