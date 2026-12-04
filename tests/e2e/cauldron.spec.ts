import { expect, test, type Page } from "@playwright/test";

/** Fire real drag events at the window, the way a browser does when a file is dragged in from the desktop. */
async function dragFile(page: Page, name: string, type: string, step: "enter" | "drop") {
  await page.evaluate(
    ([n, t, s]) => {
      const dt = new DataTransfer();
      dt.items.add(new File(["fake"], n, { type: t }));
      const ev = (kind: string) => new DragEvent(kind, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: 400, clientY: 120 });
      if (s === "enter") window.dispatchEvent(ev("dragenter"));
      else window.dispatchEvent(ev("drop"));
    },
    [name, type, step],
  );
}

const rite = (page: Page) => page.getByTestId("cauldron");

test.beforeEach(async ({ page }) => {
  await page.goto("/house");
  await expect(page.getByTestId("monthly-drain")).toBeVisible();
});

test("dragging a file turns the app into the dungeon, and the ritual ends in a prefilled form", async ({ page }) => {
  await dragFile(page, "adobe-receipt.png", "image/png", "enter");
  await expect(rite(page)).toHaveAttribute("data-phase", "dragging");
  await expect(rite(page)).toContainText(/drop it into the cauldron/i);
  await expect(rite(page).getByRole("img", { name: /underground dungeon/i })).toBeVisible();

  await dragFile(page, "adobe-receipt.png", "image/png", "drop");
  await expect(rite(page)).toHaveAttribute("data-phase", /absorbing|stirring/);
  await expect(rite(page)).toHaveAttribute("data-phase", "stirring", { timeout: 8000 });
  await expect(rite(page)).toContainText(/Exorcist is reading it/i);

  // Details fly out of the pot as gems, one per field the reader found.
  await expect(rite(page)).toHaveAttribute("data-phase", "emitting", { timeout: 10_000 });
  await expect(page.getByTestId("gem-vendor")).toContainText("Adobe");
  await expect(page.getByTestId("gem-amountMinor")).toContainText("$19.99");

  // Then the form appears with the details filled in.
  const form = page.getByTestId("cauldron-form");
  await expect(form).toBeVisible({ timeout: 15_000 });
  await expect(form.getByLabel("Name")).toHaveValue("Adobe Creative Cloud All Apps");
  await expect(form.getByLabel(/Cost/)).toHaveValue("19.99");
  await expect(form.getByRole("radio", { name: "Feeder" })).toHaveAttribute("aria-checked", "true");
  await expect(form).toContainText("Offline reader"); // the e2e backend is the labelled mock

  // Nothing is saved until the human presses the button.
  const drainBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!).possessions.length);
  expect(drainBefore).toBe(10);

  await form.getByRole("button", { name: "Summon into the House" }).click();
  await expect(rite(page)).toHaveCount(0);

  const saved = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("possession.house.v1")!);
    const p = s.possessions.find((x: { name: string }) => x.name === "Adobe Creative Cloud All Apps");
    return { possessions: s.possessions.length, evidence: s.evidence[0], pid: p?.id, linked: p?.evidenceIds.includes(s.evidence[0].id) };
  });
  expect(saved.possessions).toBe(10);
  expect(saved.evidence).toMatchObject({ fileName: "adobe-receipt.png", possessionId: saved.pid });
  expect(saved.linked).toBe(true);
  await expect(page.getByTestId("possessions").getByText("Adobe Creative Cloud All Apps")).toBeVisible();
});

test("when the reader finds nothing the pot belches smoke, and you can fill the form by hand", async ({ page }) => {
  await dragFile(page, "IMG_0042.jpg", "image/jpeg", "enter");
  await dragFile(page, "IMG_0042.jpg", "image/jpeg", "drop");

  await expect(rite(page)).toHaveAttribute("data-phase", "error", { timeout: 12_000 });
  await expect(page.getByTestId("cauldron-error")).toContainText("Nothing readable");

  await page.getByRole("button", { name: "Fill it in by hand" }).click();
  const form = page.getByTestId("cauldron-form");
  await expect(form).toContainText("Fill it in by hand");
  await expect(form.getByLabel("Name")).toHaveValue("");

  await form.getByLabel("Name").fill("Library card");
  await form.getByRole("radio", { name: "Document" }).click();
  await form.getByRole("button", { name: "Summon into the House" }).click();
  await expect(page.getByTestId("possessions").getByText("Library card")).toBeVisible();
});

test("retry restarts the ritual", async ({ page }) => {
  await dragFile(page, "IMG_0042.jpg", "image/jpeg", "enter");
  await dragFile(page, "IMG_0042.jpg", "image/jpeg", "drop");
  await expect(rite(page)).toHaveAttribute("data-phase", "error", { timeout: 12_000 });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(rite(page)).toHaveAttribute("data-phase", /absorbing|stirring/);
  await expect(rite(page)).toHaveAttribute("data-phase", "error", { timeout: 12_000 });
});

test("skip jumps straight to the form, and Escape closes without saving", async ({ page }) => {
  await dragFile(page, "adobe-receipt.png", "image/png", "enter");
  await dragFile(page, "adobe-receipt.png", "image/png", "drop");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId("cauldron-form")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(rite(page)).toHaveCount(0);
  const n = await page.evaluate(() => JSON.parse(localStorage.getItem("possession.house.v1")!).possessions.length);
  expect(n).toBe(10);
});

test("dragging out of the window cancels, and a non-file drag does nothing", async ({ page }) => {
  await dragFile(page, "adobe-receipt.png", "image/png", "enter");
  await expect(rite(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new DragEvent("dragleave", { bubbles: true, relatedTarget: null })));
  await expect(rite(page)).toHaveCount(0);

  await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData("text/plain", "just text");
    window.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true }));
  });
  await expect(rite(page)).toHaveCount(0);
});

test("Quick Summon offers the file picker, so keyboard users can reach the ritual", async ({ page }) => {
  await page.getByRole("button", { name: /Quick Summon/ }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Read a receipt instead/ }).click();
  const fc = await chooser;
  await fc.setFiles({ name: "netflix-receipt.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(rite(page)).toBeVisible();
  await expect(page.getByTestId("cauldron-form")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("cauldron-form").getByLabel("Name")).toHaveValue(/Netflix/);
});

test.describe("with reduced motion preferred", () => {
  test.use({ reducedMotion: "reduce" });

  test("shows a still dungeon and still reaches the form quickly", async ({ page }) => {
    await dragFile(page, "adobe-receipt.png", "image/png", "enter");
    await dragFile(page, "adobe-receipt.png", "image/png", "drop");
    // No falling document sprite, no flying gems: the steps fade in place.
    await expect(page.getByTestId("cauldron-form")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("cauldron-form").getByLabel("Name")).toHaveValue("Adobe Creative Cloud All Apps");
  });
});

test("an unsupported file type is explained, not swallowed", async ({ page }) => {
  await dragFile(page, "notes.txt", "text/plain", "enter");
  await dragFile(page, "notes.txt", "text/plain", "drop");
  await expect(rite(page)).toHaveAttribute("data-phase", "error", { timeout: 12_000 });
  await expect(page.getByTestId("cauldron-error")).toContainText(/image .* or a PDF/i);
});
