import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { played, soundOf, TUNE, wavOf } from "../unit/band";

const LEAD = 0.3;
const TWICE = played(2);
const recording = { name: "my_band.wav", mimeType: "audio/wav", buffer: Buffer.from(wavOf(soundOf(TWICE, { lead: LEAD }))) };
const SUNG = 2 * TUNE.melody.length;

const melody = (page: Page) => page.getByRole("listitem").filter({ has: page.getByTestId("hearing-melody") });

/** Touches the sky where a note is drawn, while the song is at its start. */
async function touchNote(page: Page, { start, midi }: { start: number; midi: number }) {
  const { x, y, width, height } = (await page.getByTestId("hearing-sky").boundingBox())!;
  const pitches = TWICE.map((note) => note.midi);
  const [low, high] = [Math.min(...pitches) - 2, Math.max(...pitches) + 2];
  await page.mouse.click(x + (LEAD + start + 0.1) * 90, y + ((high - midi + 0.5) / (high - low + 1)) * height);
  expect(width).toBeGreaterThan(400);
}

test("a recording is heard note by note, corrected by hand, and grows into an island", async ({ page }) => {
  await page.goto("/studio/#/music");
  await page.getByTestId("add-midi").setInputFiles(recording);
  const hearing = page.getByTestId("hearing");
  await expect(hearing).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });
  await expect(page.getByTestId("hearing-status")).toHaveText(/^6\d .*120/);
  await expect(melody(page)).toContainText(`${SUNG} notes`);

  // A touch takes a note away, another one brings it back.
  await page.waitForTimeout(1500); // the view closes in on the notes
  await touchNote(page, TUNE.melody[1]);
  await expect(melody(page)).toContainText(`${SUNG - 1} notes`);
  await touchNote(page, TUNE.melody[1]);
  await expect(melody(page)).toContainText(`${SUNG} notes`);

  await page.getByTestId("hearing-play").click();
  await expect.poll(async () => Number(await page.getByTestId("hearing-seek").inputValue()), { timeout: 20_000 }).toBeGreaterThan(1);
  await page.getByTestId("hearing-play").click();

  // A voice that rests is not in the song.
  await page.getByTestId("hearing-bass").click();
  await expect(page.getByTestId("hearing-bass")).toHaveAttribute("aria-pressed", "false");
  const saved = page.waitForEvent("download");
  await page.getByTestId("hearing-download").click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("my band.mid");
  const { tempo, events } = parseMidiArrayBuffer(new Uint8Array(await readFile(await file.path())).buffer);
  expect(Math.round(tempo)).toBe(120);
  expect([...new Set(events.map(({ instrument }) => instrument))].sort()).toEqual(["piano", "violin"]);

  await page.getByTestId("hearing-keep").click();
  await expect(hearing).toHaveCount(0);
  await expect(page.getByTestId("song-choices").getByRole("listitem").filter({ has: page.locator("input:checked") })).toHaveText(/my band/);
  await expect(page.getByTestId("ask-hint")).toContainText("2");
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
});

test("a file that nobody can hear says so, and leaves the page as it was", async ({ page }) => {
  await page.goto("/studio/#/midi");
  const songs = page.getByTestId("midi-library").getByRole("listitem");
  await expect(songs).toHaveCount(5);
  await page.getByTestId("midi-file").setInputFiles([
    { name: "broken.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("not a sound") },
    { name: "silence.wav", mimeType: "audio/wav", buffer: Buffer.from(wavOf(new Float32Array(44_100))) }
  ]);
  const hearing = page.getByTestId("hearing");
  await expect(hearing.getByRole("alert")).toContainText("broken.mp3");
  await page.keyboard.press("Escape");
  await expect(hearing.getByRole("alert")).toContainText("silence.wav", { timeout: 30_000 });
  await page.getByTestId("hearing-close").click();
  await expect(hearing).toHaveCount(0);
  await expect(songs).toHaveCount(5);
});
