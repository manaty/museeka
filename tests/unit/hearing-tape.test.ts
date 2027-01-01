import { describe, expect, it } from "vitest";
import { RATE } from "../../src/hearing/heard";
import { resampler } from "../../src/hearing/resample";
import { LONGEST } from "../../src/studio/hearing/ear";
import { roll } from "../../src/studio/hearing/recorder";
import { Tape } from "../../src/studio/hearing/tape";

const wave = (rate: number, pitch: number, seconds = 1) => Float32Array.from({ length: rate * seconds }, (_, at) => 0.5 * Math.sin((2 * Math.PI * pitch * at) / rate));
/** The largest difference, away from the edges where the sound starts and stops. */
const farthest = (a: Float32Array, b: (at: number) => number) => a.subarray(500, a.length - 500).reduce((most, value, at) => Math.max(most, Math.abs(value - b(at + 500))), 0);

describe("A sound brought to the rate of the ear", () => {
  it.each([44100, 48000, 96000])("keeps its notes, and loses what is too high to be one, from %i samples a second", (rate) => {
    for (const pitch of [55, 440, 4186]) {
      const [slower, meant] = [resampler(rate, RATE)(wave(rate, pitch)), wave(RATE, pitch)];
      expect(slower.length / RATE).toBeCloseTo(1, 2);
      expect(farthest(slower, (at) => meant[at])).toBeLessThan(0.002);
    }
    // At this rate, it would be heard as a note of 7 050 hertz.
    expect(farthest(resampler(rate, RATE)(wave(rate, 15000)), () => 0)).toBeLessThan(0.002);
  });

  it("is the same in one piece or in blocks of any size", () => {
    const sound = wave(48000, 440);
    const inBlocks = resampler(48000, RATE);
    const blocks: number[] = [];
    for (let at = 0, size = 1; at < sound.length; at += size, size = (size * 7) % 1013) blocks.push(...inBlocks(sound.subarray(at, at + size)));
    const whole = resampler(48000, RATE)(sound);
    expect(blocks).toHaveLength(whole.length);
    expect(farthest(whole, (at) => blocks[at])).toBeLessThan(1e-6);
  });
});

describe("A tape", () => {
  const second = (loud: number) => new Float32Array(RATE).fill(loud);
  const recorded = (...seconds: number[]) => {
    const tape = new Tape();
    const take = roll(tape);
    for (const loud of seconds) take(second(loud));
    return tape;
  };

  it("begins with the first sound, and goes on through a pause", () => {
    const tape = recorded(0, 0, 0.0005, 0.2, 0, 0, 0, 0.3);
    expect(tape.seconds).toBe(5);
    expect(tape.ended).toBe(false);
    expect([tape.sound[0], tape.sound[RATE], tape.sound[5 * RATE - 1]].map((value) => value.toFixed(1))).toEqual(["0.2", "0.0", "0.3"]);
  });

  it("ends by itself after a long silence, and leaves most of it out", () => {
    const tape = recorded(0.2, 0.2, 0, 0, 0, 0, 0, 0.9);
    expect(tape.ended).toBe(true);
    expect(tape.seconds).toBe(2.5);
  });

  it("ends in a room too, where a microphone never hears nothing", () => {
    const tape = recorded(0.003, 0.5, 0.02, 0.5, 0.004, 0.003, 0.002, 0.003, 0.004, 0.5);
    expect(tape.ended).toBe(true);
    expect(tape.seconds).toBe(4.5);
  });

  it("ends when it is as long as a tape can be", () => {
    const tape = recorded(...Array<number>(LONGEST + 5).fill(0.1));
    expect(tape.ended).toBe(true);
    expect(tape.seconds).toBe(LONGEST);
  });

  it("tells those who wait that something came in, or that nothing more will", async () => {
    const tape = new Tape();
    const first = tape.holds(0);
    tape.add(second(0.1));
    tape.add(second(0.1));
    await expect(first).resolves.toBe(true);
    const [next, far] = [tape.holds(1), tape.holds(2)];
    tape.end();
    await expect(next).resolves.toBe(true);
    await expect(far).resolves.toBe(false);
  });
});
