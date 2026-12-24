import { describe, expect, it } from "vitest";
import { writeWav } from "../../src/compose/files/wav";
import { CYMBAL, DRUMS } from "../../src/compose/perform";
import { beatKit, KITS } from "../../src/compose/sound/drums";
import { hall } from "../../src/compose/sound/space";
import { CHOICES, PROGRAMS, VOICE_IDS } from "../../src/compose/voices";

const ascii = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));

describe("WAV files", () => {
  const channels = [new Float32Array([0, 0.5, -0.5, 2]), new Float32Array([1, -1, 0, 0])];

  it("hold every sample, and never let one run past the edge", () => {
    const bytes = writeWav(channels, 44100);
    const view = new DataView(bytes.buffer);
    expect([ascii(bytes, 0), ascii(bytes, 8), ascii(bytes, 36)]).toEqual(["RIFF", "WAVE", "data"]);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(view.getUint32(40, true)).toBe(4 * 2 * 2);
    expect(Array.from({ length: 8 }, (_, index) => view.getInt16(44 + index * 2, true))).toEqual([0, 32767, 16384, -32767, -16383, 0, 32767, 0]);
  });

  it("tell game engines where to loop", () => {
    const bytes = writeWav(channels, 44100, { loop: true });
    const view = new DataView(bytes.buffer);
    const at = 44 + 16;
    expect(ascii(bytes, at)).toBe("smpl");
    expect(view.getUint32(at + 36, true)).toBe(1);
    expect([view.getUint32(at + 52, true), view.getUint32(at + 56, true)]).toEqual([0, 3]);
    expect(bytes.length).toBe(at + 68);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
  });
});

describe("Drums", () => {
  it("make every sound of every kit, the same each time, ending in silence", () => {
    for (const id of KITS) {
      const kit = beatKit(id, 8000);
      expect([...kit.keys()].sort((a, b) => a - b)).toEqual([...Object.values(DRUMS), CYMBAL].sort((a, b) => a - b));
      const again = beatKit(id, 8000);
      for (const [number, { samples }] of kit) {
        const peak = samples.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
        expect(peak, `${id} ${number}`).toBeCloseTo(1, 5);
        expect(Math.abs(samples.at(-1)!), `${id} ${number}`).toBeLessThan(0.02);
        expect(again.get(number)!.samples).toEqual(samples);
      }
    }
  });
});

describe("The hall", () => {
  it("fades to silence, and gives each ear its own echoes", () => {
    const [left, right] = hall(8000);
    const energy = (wave: Float32Array, from: number, to: number) => wave.slice(from, to).reduce((sum, value) => sum + value ** 2, 0);
    expect(left).not.toEqual(right);
    expect(energy(left, 16000, 19200)).toBeLessThan(energy(left, 0, 3200) / 1000);
  });
});

describe("Voices", () => {
  it("are all offered to a part, and all have a General MIDI program", () => {
    const offered = new Set(Object.values(CHOICES).flat());
    for (const id of VOICE_IDS) {
      expect(offered.has(id), id).toBe(true);
      expect(PROGRAMS[id], id).toBeTypeOf("number");
    }
  });
});
