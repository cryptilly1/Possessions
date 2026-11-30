import { expect, test, type Page } from "@playwright/test";

const KEY = "possession.house.v1";
const state = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);

test("practice: the Exorcist walks the sample store, names the tricks, waits for your click, and brings proof home", async ({ page, context }) => {
  test.slow();
  await page.goto("/dungeon/rites");
  await page.getByTestId("exorcist-practice").click();

  const dialog = page.getByTestId("exorcist-dispatch");
  await expect(dialog).toContainText("Send the Exorcist after Northwind Streaming?");
  await expect(dialog).toContainText("4 of 5");
  const [store] = await Promise.all([context.waitForEvent("page"), dialog.getByTestId("exorcist-send").click()]);

  // Sending it was the approval: the rite is on the board and in progress.
  await expect.poll(async () => (await state(page)).rites.find((r: { title: string }) => r.title === "Exorcise Northwind Streaming")?.status).toBe("doing");

  const overlay = store.getByTestId("exorcist-overlay");
  const approve = overlay.getByTestId("exorcist-approve");
  await expect(approve).toBeVisible({ timeout: 60_000 });
  await expect(store.getByRole("heading", { name: "Are you sure?" })).toBeVisible();

  const tags = overlay.getByTestId("exorcist-patterns");
  for (const name of ["Disguised exit", "Forced survey", "Retention bait", "False urgency", "Confirmshaming", "Pre-checked trap", "Pause instead of cancel"]) {
    await expect(tags).toContainText(name);
  }

  // It waits for you. A script on the page pressing Approve does not count.
  await store.evaluate(() => {
    const host = document.querySelector("[data-possession-exorcist]")!;
    (host.shadowRoot!.querySelector("[data-testid=exorcist-approve]") as HTMLButtonElement).click();
  });
  await store.waitForTimeout(1500);
  await expect(store.getByRole("heading", { name: "Are you sure?" })).toBeVisible();

  await approve.click();
  await expect(store.getByRole("heading", { name: "Your membership has been cancelled." })).toBeVisible({ timeout: 15_000 });
  const ref = (await overlay.getByTestId("exorcist-reference").textContent())!;
  expect(ref).toMatch(/^NW-\d{4}[A-Z]{2}$/);

  // Home again: the proof is in Evidence, the rite waits in Review, and only your click seals it.
  await page.bringToFront();
  const back = page.getByTestId("exorcist-return");
  await expect(back).toBeVisible({ timeout: 15_000 });
  await expect(back.getByTestId("exorcist-return-reference")).toHaveText(ref);
  await expect(back.getByTestId("exorcist-return-patterns")).toContainText("Roach motel");

  const s = await state(page);
  const feeder = s.possessions.find((p: { name: string }) => p.name === "Northwind Streaming");
  expect(feeder.status).toBe("active");
  const ev = s.evidence.find((e: { possessionId?: string }) => e.possessionId === feeder.id);
  expect(ev.title).toBe(`Cancellation confirmed: Northwind Streaming (${ref})`);
  expect(s.rites.find((r: { possessionId?: string }) => r.possessionId === feeder.id).status).toBe("review");

  await back.getByTestId("exorcist-seal").click();
  await expect(back).toBeHidden();
  await expect.poll(async () => (await state(page)).possessions.find((p: { id: string }) => p.id === feeder.id).status).toBe("defeated");
});

test("without the extension it says plainly that a real vendor is out of reach", async ({ page }) => {
  await page.goto("/house");
  await page.getByRole("button", { name: "View details for Adobe Creative Cloud" }).click();
  const drawer = page.getByTestId("details-drawer");
  await drawer.getByTestId("drawer-actions").click();
  await page.getByRole("menuitem", { name: "Send the Exorcist" }).click();

  const dialog = page.getByTestId("exorcist-dispatch");
  await expect(dialog).toContainText("It opens account.adobe.com");
  await expect(dialog.getByTestId("exorcist-needs-extension")).toBeVisible();
  await expect(dialog.getByTestId("exorcist-send")).toBeDisabled();
  // Nothing was approved on the way.
  expect((await state(page)).rites.find((r: { id: string }) => r.id === "rite:exorcise:feeder_adobe")?.status ?? "todo").toBe("todo");
});
