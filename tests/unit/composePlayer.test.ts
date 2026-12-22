import { get } from "svelte/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withEnd } from "../../src/compose/game";
import { perform, type Performance, type Sound } from "../../src/compose/perform";
import { editSection } from "../../src/compose/piece";
import { stepSeconds } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { Player, type Programme } from "../../src/compose/sound/player";
import { render } from "../../src/compose/sound/render";
import { packing, takeAway } from "../../src/studio/compose/takeaway";

/** What the band was asked to play, for which moment, and when it was asked. */
type Struck = { sound: Sound; at: number; now: number };

const band = vi.hoisted(() => ({ struck: [] as Struck[], arrive: (): Promise<void> => Promise.resolve() }));

vi.mock("../../src/compose/sound/band", () => ({
  Band: class {
    context: { currentTime: number };
    constructor(context: { currentTime: number }) {
      this.context = context;
    }
    prepare = () => band.arrive();
    ready = () => band.arrive();
    play = (sound: Sound, at: number) => void band.struck.push({ sound, at, now: this.context.currentTime });
  }
}));

vi.mock("../../src/studio/storage", () => ({ download: vi.fn() }));

const param = () => ({ value: 0, setValueAtTime: () => {}, setTargetAtTime: () => {}, cancelScheduledValues: () => {} });
const node = () => ({ connect: () => {}, gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });

/** A context whose clock follows the timers of the test. */
class LiveContext {
  static open = new Set<LiveContext>();
  destination = {};
  outputLatency = 0;
  baseLatency = 0;
  createGain = node;
  createDynamicsCompressor = node;
  resume = async () => {};
  suspend = async () => {};
  close = async () => void LiveContext.open.delete(this);
  private readonly born = Date.now();

  constructor() {
    LiveContext.open.add(this);
  }

  get currentTime() {
    return (Date.now() - this.born) / 1000;
  }
}

/** A context that renders as fast as it can, and stops where it was asked to. */
class FastContext {
  /** Renders to let through before one fails. */
  static before = Infinity;
  destination = {};
  currentTime = 0;
  resume = async () => {};
  private readonly halts: Array<{ at: number; go: () => void }> = [];

  constructor(_ears: number, readonly length: number, readonly sampleRate: number) {}

  suspend(at: number) {
    return new Promise<void>((go) => this.halts.push({ at, go }));
  }

  async startRendering() {
    if (FastContext.before-- === 0) throw new Error("out of memory");
    for (const { at, go } of this.halts) {
      this.currentTime = at;
      go();
      await null;
      await null;
    }
    return new SilentBuffer(this);
  }
}

class SilentBuffer {
  readonly length: number;
  constructor({ length }: { length: number }) {
    this.length = length;
  }
  getChannelData = () => new Float32Array(this.length);
  copyToChannel = () => {};
}

const village = startPiece("village", "");
const pace = stepSeconds(village.meter, village.tempo);

/** One note for each step, whose pitch tells the step. */
const row = (length: number): Performance => ({
  sounds: Array.from({ length }, (_, at) => ({ part: "melody", at, length: 1, midi: at, velocity: 0.5, nudge: 0 })),
  length
});

const count = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => from + index);
/** Lets time go by, for the timers and the clocks alike. */
const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

beforeEach(() => {
  band.struck = [];
  band.arrive = () => Promise.resolve();
  LiveContext.open.clear();
  FastContext.before = Infinity;
  vi.stubGlobal("AudioContext", LiveContext);
  vi.stubGlobal("OfflineAudioContext", FastContext);
  vi.stubGlobal("AudioBuffer", SilentBuffer);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("The player", () => {
  let programme: Programme;
  let player: Player;
  const steps = () => band.struck.map(({ sound }) => sound.midi);
  /** Every note follows the one before by exactly one step, and is asked for in advance. */
  const expectSteadyBeat = (first = 0, by = pace) => {
    const notes = band.struck.slice(first);
    for (const [index, { at, now }] of notes.entries()) {
      expect(at).toBeGreaterThan(now);
      if (index) expect(at - notes[index - 1].at).toBeCloseTo(by, 6);
    }
  };

  beforeEach(() => {
    vi.useFakeTimers();
    programme = { piece: village, performance: row(32) };
    player = new Player(() => programme);
  });

  afterEach(() => player.stop());

  it("plays each note once, on the beat, lap after lap", async () => {
    await player.play();
    await wait(70 * pace);
    expect(steps().slice(0, 70)).toEqual([...count(0, 32), ...count(0, 32), ...count(0, 6)]);
    expectSteadyBeat();
    expect(player.position()).toBeGreaterThanOrEqual(0);
    expect(player.position()).toBeLessThan(32);
  });

  it("starts once and stops for good, however often it is asked while the instruments arrive", async () => {
    const arrivals: Array<() => void> = [];
    band.arrive = () => new Promise((resolve) => arrivals.push(resolve));
    const starts = [player.play()];
    player.stop();
    starts.push(player.play(8), player.play(16));
    for (const arrive of arrivals) arrive();
    await Promise.all(starts);
    await wait(10 * pace);
    expect(steps().slice(0, 10)).toEqual(count(8, 18));
    player.stop();
    const heard = band.struck.length;
    await wait(3);
    expect(band.struck).toHaveLength(heard);
    expect([player.playing, player.wanted, LiveContext.open.size]).toEqual([false, false, 0]);
  });

  it("starts from the last place it was shown while the instruments arrived", async () => {
    let arrive = () => {};
    band.arrive = () => new Promise((resolve) => (arrive = resolve));
    const start = player.play();
    player.seek(20);
    arrive();
    await start;
    await wait(3 * pace);
    expect(steps().slice(0, 3)).toEqual([20, 21, 22]);
  });

  it("can be asked again when an instrument did not arrive", async () => {
    band.arrive = () => Promise.reject(new Error("no network"));
    await expect(player.play()).rejects.toThrow("no network");
    expect([player.playing, player.wanted]).toEqual([false, false]);
    band.arrive = () => Promise.resolve();
    await player.play();
    expect(player.playing).toBe(true);
  });

  it("leaves no context behind, even when it only let a few notes be heard, or none yet", async () => {
    await player.taste(row(2).sounds);
    expect(steps()).toEqual([0, 1]);
    player.stop();
    band.arrive = () => new Promise(() => {});
    void player.play();
    player.stop();
    await wait(1);
    expect(LiveContext.open.size).toBe(0);
  });

  it("carries the beat into other music", async () => {
    await player.play();
    await wait(20 * pace);
    const next = steps().at(-1)! + 1;
    const before = player.position()!;
    player.carry((step) => step + 100);
    programme = { ...programme, performance: row(200) };
    expect(player.position()).toBeCloseTo(before + 100, 6);
    await wait(5 * pace);
    expect(steps().slice(next, next + 5)).toEqual(count(next + 100, next + 105));
    expectSteadyBeat();
  });

  it("stays where it is when the piece grows or shrinks, whatever the lap", async () => {
    await player.play();
    await wait((32 + 5) * pace);
    const heard = steps().length;
    programme = { ...programme, performance: row(48) };
    expect(player.position()).toBeCloseTo(5 - 0.08 / pace, 1);
    await wait(4 * pace);
    expect(steps().slice(heard, heard + 4)).toEqual(count(heard - 32, heard - 28));
    programme = { ...programme, performance: row(24) };
    await wait(4 * pace);
    expect(steps().slice(heard, heard + 8)).toEqual(count(heard - 32, heard - 24));
    expectSteadyBeat();
  });

  it("jumps where it is told, and takes a new tempo from the next note", async () => {
    await player.play();
    await wait(4 * pace);
    const heard = steps().length;
    player.seek(24);
    await wait(4 * pace);
    expect(steps().slice(heard, heard + 4)).toEqual([24, 25, 26, 27]);
    expectSteadyBeat(heard);
    const known = band.struck.length;
    programme = { ...programme, piece: { ...village, tempo: village.tempo * 2 } };
    await wait(4 * pace);
    expect(band.struck.length).toBeGreaterThan(known + 6);
    expectSteadyBeat(known, pace / 2);
  });

  it("takes the music back where it should be after a long sleep", async () => {
    await player.play();
    await wait(4 * pace);
    const heard = band.struck.length;
    // The timers sleep, the clock does not.
    vi.setSystemTime(Date.now() + 100 * pace * 1000);
    await wait(0.05);
    expect(steps()[heard] % 32).toBe(Math.ceil((LiveContext.open.values().next().value!.currentTime - 0.08) / pace) % 32);
  });
});

describe("The fast renderer", () => {
  it("hands every note before its time, up to the last cymbal", async () => {
    for (const scene of SCENES) {
      band.struck = [];
      const piece = startPiece(scene, scene);
      const song = withEnd(piece);
      await render(piece, song);
      expect(band.struck, scene).toHaveLength(song.sounds.length);
      expect(band.struck.filter(({ at, now }) => at < now), scene).toEqual([]);
    }
  });

  it("starts a loop with all that still rings from its end, however long a note lasts", async () => {
    // Two bars of a slow 4/4 last more than eight seconds.
    const slow = editSection({ ...startPiece("blank", ""), meter: "4/4", tempo: 52 }, 0, () => ({ span: 2, theme: [{ at: 0, length: 32, step: 0 }] }));
    const performance = perform(slow);
    const step = stepSeconds(slow.meter, slow.tempo);
    expect(Math.max(...performance.sounds.map(({ length }) => length)) * step).toBeGreaterThan(8);
    const loop = await render(slow, performance, { loop: true });
    const seconds = performance.length * step;
    expect(loop.length).toBe(Math.round(seconds * 44100));
    const start = Math.max(...band.struck.map(({ at }) => at)) - performance.sounds.at(-1)!.at * step;
    const handed = new Set(band.struck.map(({ sound, at }) => `${sound.part} ${sound.midi} ${(at - start).toFixed(2)}`));
    const ringing = [1, 2].flatMap((laps) =>
      performance.sounds
        .map((sound) => ({ ...sound, at: sound.at * step - laps * seconds, end: (sound.at + sound.length) * step - laps * seconds }))
        .filter(({ end }) => end > -5)
    );
    expect(ringing.length).toBeGreaterThan(0);
    for (const { part, midi, at } of ringing) expect(handed).toContain(`${part} ${midi} ${at.toFixed(2)}`);
  });

  it("can be asked again after a failure, and forgets what was still on its way", async () => {
    FastContext.before = 1;
    await expect(takeAway("kit", village)).rejects.toThrow("out of memory");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(get(packing)).toBeNull();
  });
});
