// @vitest-environment node
import { describe, expect, test } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { encodeSample, layer, presets, readRecipe, RATE, variations, vary } from "../../src/sound/recipe";
import { render, wav } from "../../src/sound/render";
import { sf2, sfz } from "../../src/studio/sound/banks";

const all = presets(true);
describe("Portable sounds", () => {
  test.each(all)("$name is small and deterministic", (recipe) => {
    const json = JSON.stringify(recipe);
    expect(new TextEncoder().encode(json).length).toBeLessThan(1024);
    const samples = render(readRecipe(json));
    expect(samples.length).toBe(Math.round(recipe.seconds * RATE));
    expect(samples.every((x) => Math.abs(x) <= 1)).toBe(true);
    expect(samples.some((x) => Math.abs(x) > 0.05)).toBe(true);
    expect(samples.every((x, i) => Number.isFinite(x))).toBe(true);
    expect(Buffer.from(samples.buffer).equals(Buffer.from(render(recipe).buffer))).toBe(true);
    expect(readRecipe(JSON.stringify(vary(recipe))).layers).toHaveLength(recipe.layers.length);
    if (recipe.mode !== "loop") expect(Math.abs(samples.at(-1)!)).toBe(0);
  });
  test("rejects invalid values, excessive layers, unexpected keys and bad PCM", () => {
    for (const bad of [
      { format: "museeka/2" },
      { seconds: 1e9 },
      { seed: -1 },
      { unknown: 1 },
      { layers: [] },
      { layers: Array(5).fill(layer("bar")) },
      { layers: [layer("sample")] },
      { layers: [{ ...layer("sample"), pcm: "0000gggg" }] }
    ]) {
      expect(() => readRecipe(JSON.stringify({ ...all[0], ...bad }))).toThrow();
    }
  });
  test("sample words preserve sign and effects change the signal", () => {
    const pcm = encodeSample(new Float32Array([0, 1, -1, 0]));
    expect(pcm).toBe("00007fff80010000");
    const test = { ...all[0], layers: [{ ...layer("sample", 261.63, 1, 0, 0, 0), pcm }] };
    const samples = render(test);
    expect(samples[1]).toBeGreaterThan(0);
    expect(samples[2]).toBeLessThan(0);
    expect(Math.abs(samples[8641])).toBeGreaterThan(0);
    expect(render({ ...test, echo: 0 })[8641]).toBe(0);
  });
  test("WAV, SFZ archive and reloadable SoundFont", async () => {
    const { SoundBankLoader } = await import("spessasynth_core");
    const recipe = all[4],
      data = render(recipe);
    const file = await wav(data).arrayBuffer();
    expect(new DataView(file).getUint32(24, true)).toBe(RATE);
    expect(file.byteLength).toBe(44 + 2 * data.length);
    const archive = unzipSync(new Uint8Array(await (await sfz(recipe, data)).arrayBuffer()));
    expect(strFromU8(archive["sound.sfz"])).toContain("loop_continuous");
    expect(archive["take.wav"].length).toBe(file.byteLength);
    const bank = SoundBankLoader.fromArrayBuffer(await (await sf2(recipe, data)).arrayBuffer());
    expect(bank.presets).toHaveLength(1);
    expect(bank.samples[0].originalKey).toBe(60);
    expect(bank.samples[0].sampleRate).toBe(RATE);
    expect(bank.samples[0].loopEnd).toBe(data.length);
  });
});

test("a sequence of impacts can be replayed without adjacent duplicates", () => {
  const a = variations(all[2]),
    b = variations(all[2]);
  let previous = Infinity;
  for (let i = 0; i < 100; i++) {
    const value = a();
    expect(value).not.toBe(previous);
    expect(value).toEqual(b());
    previous = value;
  }
});
