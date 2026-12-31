import { beforeEach, describe, expect, it, vi } from "vitest";
import { BINS, FRAMES, HOP, KEPT, KEYS, type Heard } from "../../src/hearing/heard";
import { isSound, listenTo } from "../../src/studio/hearing/ear";
import { starAt } from "../../src/studio/hearing/sky";
import type { Answer, Task } from "../../src/studio/hearing/worker";

/** Ears that answer at once, with a mark of what they were asked. */
const { ears, room } = vi.hoisted(() => ({ ears: [] as Array<{ asked: number; gone: boolean }>, room: { failing: false } }));
vi.mock("../../src/studio/hearing/worker?worker&inline", () => ({
  default: class {
    asked = 0;
    gone = false;
    onmessage: (event: { data: Answer }) => void = () => {};

    constructor() {
      ears.push(this);
    }

    postMessage(task: Task) {
      this.asked++;
      const answer = (): Answer => {
        if (room.failing) return { error: "No memory left" };
        if ("heard" in task) return { understood: { notes: Array.from(task.heard.held.filter((_, at) => at % (KEPT * KEYS) === 0), (sure) => ({ start: 0, end: 1, midi: 60, velocity: 1, sure })), pulse: { beats: [], bar: 4, first: 0, steady: false } } };
        // The first sample that is kept says which moment it is.
        const mark = task.window[(FRAMES - KEPT) / 2 * HOP];
        return { heard: { held: new Float32Array(KEPT * KEYS).fill(mark), starts: new Float32Array(KEPT * KEYS), levels: new Float32Array(KEPT * BINS) } };
      };
      queueMicrotask(() => this.onmessage({ data: answer() }));
    }

    terminate() {
      this.gone = true;
    }
  }
}));

describe("Listening to a recording", () => {
  beforeEach(() => {
    ears.length = 0;
    room.failing = false;
  });

  it("tells a recording from a MIDI file, whatever the browser makes of it", () => {
    for (const [name, type] of [["song.mp3", "audio/mpeg"], ["SONG.MP3", ""], ["memo.m4a", "audio/x-m4a"], ["take 2.wav", ""], ["film.mp4", "video/mp4"], ["no ending", "audio/ogg"]]) {
      expect(isSound({ name, type }), name).toBe(true);
    }
    for (const [name, type] of [["song.mid", "audio/midi"], ["song.MIDI", "audio/x-midi"], ["song.kar", "audio/midi"], ["song.mid", ""], ["no ending", "audio/mid"], ["island.json", "application/json"], ["photo.jpg", "image/jpeg"]]) {
      expect(isSound({ name, type }), name).toBe(false);
    }
  });

  it("hears every moment once, with several ears, and puts each in its place", async () => {
    const turns = 7;
    const sound = Float32Array.from({ length: turns * KEPT * HOP }, (_, at) => 1 + Math.floor(at / (KEPT * HOP)));
    const heard: number[] = [];
    const { notes } = await listenTo(sound, (turn, { held }: Heard) => heard.push(turn, held[0])).done;
    expect(notes.map(({ sure }) => sure)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(heard).toHaveLength(2 * turns);
    for (let index = 0; index < heard.length; index += 2) expect(heard[index + 1]).toBe(heard[index] + 1);
    expect(ears.reduce((sum, { asked }) => sum + asked, 0)).toBe(turns + 1);
    expect(ears.every(({ gone }) => gone)).toBe(true);
  });

  it("finds nothing in a sound shorter than what an ear can tell", async () => {
    await expect(listenTo(new Float32Array(HOP - 1), () => {}).done).resolves.toMatchObject({ notes: [] });
  });

  it("says when it cannot go on, and lets every ear go", async () => {
    room.failing = true;
    await expect(listenTo(new Float32Array(9 * KEPT * HOP), () => {}).done).rejects.toThrow("No memory left");
    expect(ears.length).toBeGreaterThan(0);
    expect(ears.every(({ gone }) => gone)).toBe(true);
  });

  it("finds the note under a finger, even beside a short one, and none too far away", () => {
    // A hundred points a second, ten for each key from 60 to 69.
    const [size, view] = [{ width: 400, height: 100 }, { from: 2, seconds: 4, low: 60, high: 69 }];
    const [long, short] = [{ start: 3, end: 5, midi: 65 }, { start: 3.5, end: 3.52, midi: 67 }];
    const at = (x: number, y: number) => starAt([long, short], size, view, x, y);
    expect(at(200, 45)).toBe(long);
    expect(at(151, 25)).toBe(short);
    expect(at(158, 28)).toBe(short);
    expect(at(90, 45)).toBe(long);
    expect(at(80, 45)).toBeNull();
    expect(at(200, 80)).toBeNull();
  });
});
