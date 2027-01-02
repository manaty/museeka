import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { writeWav } from "../../src/compose/files/wav";
import { vocalRate, vocalSamples } from "../../src/compose/singing/synth";
import { parseMidiArrayBuffer } from "../../src/music/midi";

// This opt-in test fetches 652 MB of model data. SOME weights are non-commercial only.
test("Demucs and SOME recover a synthetic solo mixed with a pulsed bass", async ({ page }) => {
  test.skip(process.env.MUSEEKA_VOCAL_MODELS !== "noncommercial");
  test.setTimeout(600000);
  const pitches = [57, 59, 61, 62];
  const voice = new Float32Array(vocalRate * pitches.length);
  pitches.forEach((midi, i) => {
    const note = vocalSamples({
      engine: "neural", at: i * 4, length: 4, level: 1, desk: 2, count: 1, spread: 0, air: 0.12,
      vibrato: 0.25, linked: false, breath: false, midi, syllable: { text: "la", onset: "l", vowel: "a", coda: "" }
    }, 0.93);
    voice.set(note, i * vocalRate);
  });
  const mix = voice.map((v, i) => {
    const t = i / vocalRate;
    const tone = (hz: number) => Math.sin(2 * Math.PI * hz * t);
    return v + Math.exp(-5 * (t % 0.5)) * (0.081 * tone(82.41) + 0.06 * tone(123.47) + 0.04 * tone(164.81));
  });
  const by = (id: string) => page.getByTestId(id);
  await page.goto("/studio/#/midi");
  await by("midi-file").setInputFiles({ name: "test.wav", mimeType: "audio/wav", buffer: Buffer.from(writeWav([mix], vocalRate)) });
  const panel = by("vocal-panel");
  await panel.locator("summary").first().click();
  await by("vocal-separate").click();
  await expect(panel.getByRole("status")).toHaveCount(0, { timeout: 240000 });
  await expect(panel.getByRole("alert")).toHaveCount(0);
  const saved = page.waitForEvent("download");
  await by("vocal-wav").click();
  const wav = await readFile(await (await saved).path());
  expect(wav.readUInt32LE(24)).toBe(44100);
  let before = 0, after = 0;
  for (let i = 0; i < voice.length; i++) {
    before += (mix[i] - voice[i]) ** 2;
    after += (wav.readInt16LE(44 + i * 4) / 32768 - voice[i]) ** 2;
  }
  expect(after).toBeLessThan(before * 0.25);
  await panel.locator("summary").last().click();
  await panel.locator(".advanced input").check();
  await by("vocal-some").click();
  await expect(panel.getByRole("status")).toHaveCount(0, { timeout: 300000 });
  await expect(panel).toContainText("4 notes");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  const midiEvent = page.waitForEvent("download");
  await by("vocal-midi").click();
  const midi = await readFile(await (await midiEvent).path());
  expect(parseMidiArrayBuffer(new Uint8Array(midi).buffer).tracks![0].notes.map(n => n.midi)).toEqual(pitches);
});
