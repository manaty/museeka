import { beforeEach, describe, expect, it, vi } from "vitest";
import { BINS, FRAMES, HOP, KEPT, KEYS, nothingYet, secondsOf, type Heard } from "../../src/hearing/heard";
import { secondsOfMp3 } from "../../src/hearing/mp3";
import { isSound, listenTo, makeSense, together } from "../../src/studio/hearing/ear";
import { starAt, starFrom } from "../../src/studio/hearing/sky";
import { Tape } from "../../src/studio/hearing/tape";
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
        if ("heard" in task) {
          const notes = Array.from(task.heard.held.filter((_, at) => at % (KEPT * KEYS) === 0), (sure) => ({ start: 0, end: 1, midi: 60, velocity: 1, sure }));
          return { understood: { notes, pulse: { beats: [0, 0.5], bar: 4, first: 0, steady: false } }, heard: task.heard };
        }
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

/** A sound that says at each moment which turn it is for, from 1 on. */
const marked = (turns: number) => Float32Array.from({ length: turns * KEPT * HOP }, (_, at) => 1 + Math.floor(at / (KEPT * HOP)));

/** A sound that is all there. */
const whole = (sound: Float32Array<ArrayBuffer>) => {
  const tape = new Tape(sound);
  tape.end();
  return tape;
};

describe("Listening to a recording", () => {
  beforeEach(() => {
    ears.length = 0;
    room.failing = false;
  });

  it("tells a recording from a MIDI file, whatever the browser makes of it", () => {
    for (const [name, type] of [["song.mp3", "audio/mpeg"], ["SONG.MP3", ""], ["memo.m4a", "audio/x-m4a"], ["take 2.wav", ""], ["film.mp4", "video/mp4"], ["IMG_0042.MOV", ""], ["no ending", "audio/ogg"], ["no ending", "video/quicktime"]]) {
      expect(isSound({ name, type }), name).toBe(true);
    }
    for (const [name, type] of [["song.mid", "audio/midi"], ["song.MIDI", "audio/x-midi"], ["song.kar", "audio/midi"], ["song.mid", ""], ["no ending", "audio/mid"], ["island.json", "application/json"], ["photo.jpg", "image/jpeg"]]) {
      expect(isSound({ name, type }), name).toBe(false);
    }
  });

  it("hears every moment once, with several ears, and puts each in its place", async () => {
    const turns = 7;
    const heard: number[] = [];
    const { understood } = await listenTo(whole(marked(turns)), (turn, { held }: Heard) => heard.push(turn, held[0])).done;
    expect(understood.notes.map(({ sure }) => sure)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(heard).toHaveLength(2 * turns);
    for (let index = 0; index < heard.length; index += 2) expect(heard[index + 1]).toBe(heard[index] + 1);
    expect(ears.reduce((sum, { asked }) => sum + asked, 0)).toBe(turns + 1);
    expect(ears.every(({ gone }) => gone)).toBe(true);
  });

  it("hears a sound while it is still coming in, then all of it once it ends", async () => {
    const tape = new Tape();
    const heard: number[] = [];
    const { done } = listenTo(tape, (turn) => heard.push(turn));
    const sound = marked(4);
    tape.add(sound.subarray(0, 2.4 * KEPT * HOP));
    await vi.waitFor(() => expect(heard).toEqual([0, 1])); // what follows a turn has to be there too
    tape.add(sound.subarray(2.4 * KEPT * HOP));
    tape.end(0.5 * KEPT * HOP);
    const { understood, heard: all } = await done;
    expect(understood.notes.map(({ sure }) => sure)).toEqual([1, 2, 3, 4]);
    expect(all.held).toHaveLength(3.5 * KEPT * KEYS);
    expect(ears.every(({ gone }) => gone)).toBe(true);
  });

  it("makes sense of a part as if it were alone, and puts it back in its place", async () => {
    const heard = nothingYet(3 * KEPT * HOP);
    heard.held.forEach((_, at) => (heard.held[at] = Math.floor(at / (KEPT * KEYS)))); // which turn it was heard in
    const { notes, pulse } = await makeSense(heard, secondsOf(KEPT), secondsOf(3 * KEPT)).done;
    expect(notes.map(({ start, sure }) => [start, sure])).toEqual([1, 2].map((turn) => [secondsOf(KEPT), turn]));
    expect(pulse.beats).toEqual([secondsOf(KEPT), secondsOf(KEPT) + 0.5]);
    expect(heard.held).toHaveLength(3 * KEPT * KEYS); // and the whole is still there for another part
    expect(ears.every(({ gone }) => gone)).toBe(true);
  });

  it("finds nothing in a sound shorter than what an ear can tell", async () => {
    await expect(listenTo(whole(new Float32Array(HOP - 1)), () => {}).done).resolves.toMatchObject({ understood: { notes: [] } });
  });

  it("says when it cannot go on, and lets every ear go", async () => {
    room.failing = true;
    await expect(listenTo(whole(new Float32Array(9 * KEPT * HOP)), () => {}).done).rejects.toThrow("No memory left");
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

    // A glimmer often lies under a note of the same key, and has to be touched beside it.
    const under = { start: 2.5, end: 5.5, midi: 65 };
    const over = (x: number) => starAt([under, long], size, view, x, 45);
    expect(over(200)).toBe(long);
    expect(over(60)).toBe(under);
  });

  it("goes from one note to another with the arrows of the keyboard", () => {
    // A long low note, two others with it, then a tune above.
    const [low, middle, high, next, last] = [[1, 3, 48], [1, 2, 64], [1, 2, 67], [2, 2.5, 69], [3, 4, 45]].map(([start, end, midi]) => ({ start, end, midi }));
    const stars = [last, high, low, next, middle];
    const walk = (from: typeof low, ...keys: string[]) => keys.map((key) => (from = starFrom(stars, from, `Arrow${key}`)!));
    expect(walk(low, "Right", "Right", "Right", "Right")).toEqual([middle, high, next, last]);
    expect(walk(last, "Left", "Left", "Left", "Left")).toEqual([next, high, middle, low]);
    expect(walk(low, "Up", "Up")).toEqual([middle, high]);
    expect(walk(next, "Down", "Up")).toEqual([low, middle]);
    const nowhere = [starFrom(stars, last, "ArrowRight"), starFrom(stars, low, "ArrowLeft"), starFrom(stars, high, "ArrowUp"), starFrom(stars, low, "ArrowDown")];
    expect(nowhere).toEqual([null, null, null, null]);

    // With no note in hand yet, one starts from where the music is.
    const at = (start: number) => ({ start, end: start, midi: -Infinity });
    expect(["Right", "Up", "Down"].map((key) => starFrom(stars, at(1), `Arrow${key}`))).toEqual([low, low, low]);
    expect(starFrom(stars, at(1.2), "ArrowLeft")).toBe(high);
    expect(starFrom(stars, at(3.1), "ArrowUp")).toBeNull();
  });

  it("listens to all the channels together, or to one of them when they cancel each other", () => {
    const wave = Float32Array.from({ length: 100 }, (_, at) => Math.sin(at));
    const buffer = (...channels: Float32Array[]) => ({ length: 100, numberOfChannels: channels.length, getChannelData: (channel: number) => channels[channel] }) as unknown as AudioBuffer;
    expect(together(buffer(wave, new Float32Array(100)))[1]).toBeCloseTo(wave[1] / 2, 6);
    expect(together(buffer(wave, wave.map((value) => -value)))).toEqual(wave);
    expect(together(buffer(new Float32Array(100), new Float32Array(100)))).toEqual(new Float32Array(100));
  });
});

describe("The length of an MP3", () => {
  /** A frame of layer III without any sound in it: its version, and its places in the lists of paces and of rates. */
  const frame = (version: 1 | 2, pace: number, rate: number, size: number, padded = 0) => {
    const bytes = new Uint8Array(size + padded);
    bytes.set([0xff, version === 1 ? 0xfb : 0xf3, (pace << 4) | (rate << 2) | (padded << 1)]);
    return bytes;
  };
  const file = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));
  const [slow, fast] = [frame(1, 1, 0, 104), frame(1, 14, 0, 1044, 1)]; // 32 and 320 kilobits a second
  const SECONDS = 1152 / 44100;

  it("is counted frame by frame, whatever their pace", () => {
    expect(secondsOfMp3(file(slow, fast, fast, slow, fast))).toBeCloseTo(5 * SECONDS, 9);
    const low = frame(2, 8, 0, 208); // 64 kilobits a second, at half the rate
    expect(secondsOfMp3(file(low, low, low))).toBeCloseTo((3 * 576) / 22050, 9);
  });

  it("leaves out the picture on its cover, what is broken and what comes after", () => {
    // The picture, of 208 bytes, looks like two frames.
    const cover = file(Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 1, 80]), slow, slow);
    const broken = new Uint8Array(37).fill(0xff);
    const name = new Uint8Array(128).fill(0x54);
    expect(secondsOfMp3(file(cover, fast, slow, broken, slow, fast, fast.subarray(0, 300), name))).toBeCloseTo(4 * SECONDS, 9);
  });

  it("is unknown when there is no frame to count", () => {
    expect(secondsOfMp3(new TextEncoder().encode("not a sound at all"))).toBeUndefined();
    expect(secondsOfMp3(new Uint8Array(0))).toBeUndefined();
  });
});
