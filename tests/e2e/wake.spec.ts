import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * A stand-in for a person speaking: one-second tones with silence between them, played through Chromium's
 * fake microphone. Each tone is one "phrase". The transcription service is stood in for too, so each phrase
 * can be any words the test chooses.
 */
function phrasesWav(): string {
  const rate = 16_000;
  const on = rate * 1.0;
  const off = rate * 1.8;
  const total = (on + off) * 10;
  const data = Buffer.alloc(total * 2);
  for (let i = 0; i < total; i++) {
    const inTone = i % (on + off) < on;
    const v = inTone ? Math.round(Math.sin((2 * Math.PI * 330 * i) / rate) * 0.35 * 32767) : 0;
    data.writeInt16LE(v, i * 2);
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  const file = path.join(tmpdir(), "possession-phrases.wav");
  writeFileSync(file, Buffer.concat([head, data]));
  return file;
}

test.use({
  permissions: ["microphone"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${phrasesWav()}`] },
});

test("'Mirror, mirror' opens it and waits for one question; after the answer it stops listening", async ({ page }) => {
  test.slow();
  const heard = ["Mirror, mirror on the wall", "What can I exorcise?", "Which wards are weakening?", "Which wards are weakening?"];
  let n = 0;
  await page.route("**/api/transcribe", (route) => route.fulfill({ json: { text: heard[Math.min(n++, heard.length - 1)] } }));

  await page.goto("/house");
  await page.getByTestId("wake-toggle").click();

  // Summoned: the input says it is listening, and the mic button stops it.
  const dock = page.getByTestId("confessor-dock");
  await expect(dock).toBeVisible({ timeout: 20_000 });
  await expect(dock.getByTestId("mirror-listening")).toBeVisible();
  await expect(dock.getByTestId("mirror-mic")).toHaveAccessibleName("Stop listening");

  // The next phrase is the question, and the mirror answers it.
  await expect(dock.getByText("What can I exorcise?")).toBeVisible({ timeout: 20_000 });
  await expect(dock).toContainText("SAFE TO EXORCISE", { timeout: 20_000 });

  // Then it stops listening: later phrases are not asked, and the mic is back to "Speak".
  await expect(dock.getByTestId("mirror-listening")).toHaveCount(0);
  await expect(dock.getByTestId("mirror-mic")).toHaveAccessibleName("Speak your message");
  await page.waitForTimeout(6000);
  await expect(dock.getByText("Which wards are weakening?")).toHaveCount(0);
  // The ear is still on, waiting for the next "Mirror, mirror".
  await expect(page.getByTestId("wake-toggle")).toHaveAttribute("aria-pressed", "true");
});
