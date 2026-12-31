import { get } from "svelte/store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withEnd } from "../../src/compose/game";
import { perform, type Performance, type Sound } from "../../src/compose/perform";
import { editSection } from "../../src/compose/piece";
import { stepSeconds } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { Parade } from "../../src/compose/sound/parade";
import { Player, type Programme } from "../../src/compose/sound/player";
import { render } from "../../src/compose/sound/render";
import { packing, takeAway } from "../../src/studio/compose/takeaway";

/** What the band was asked to play, for which moment, and when it was asked. */
type Struck = { sound: Sound; at: number; now: number };

const band = vi.hoisted(() => ({
  struck: [] as Struck[],
  /** For each band called, how many notes were already on their way. */
  called: [] as number[],
  /** Where each band plays into. */
  outs: [] as Array<{ wired: boolean }>,
  arrive: (): Promise<void> => Promise.resolve()
}));

vi.mock("../../src/compose/sound/band", () => ({
  Band: class {
    context: { currentTime: number };
    constructor(context: { currentTime: number }, out: { wired: boolean }) {
      this.context = context;
      band.called.push(band.struck.length);
      band.outs.push(out);
    }
    prepare = () => band.arrive();
    ready = () => band.arrive();
    play = (sound: Sound, at: number) => void band.struck.push({ sound, at, now: this.context.currentTime });
  }
}));

vi.mock("../../src/studio/storage", () => ({ download: vi.fn() }));

const param = () => ({ value: 0, setValueAtTime: () => {}, setTargetAtTime: () => {}, cancelScheduledValues: () => {} });
const node = () => {
  const wires = { wired: false, connect: () => void (wires.wired = true), disconnect: () => void (wires.wired = false) };
  return Object.assign(wires, { gain: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
};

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
  band.called = [];
  band.outs = [];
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

describe("A parade", () => {
  /** Three pieces of 8, 4 and 12 steps, whose notes tell which one they belong to. */
  const programmes = [8, 4, 12].map((length, index): Programme => {
    const { sounds } = row(length);
    return { piece: { ...village, tempo: village.tempo * (index === 1 ? 2 : 1) }, performance: { sounds: sounds.map((sound) => ({ ...sound, midi: index * 100 + sound.midi })), length } };
  });
  const paces = programmes.map(({ piece }) => stepSeconds(piece.meter, piece.tempo));
  const heard = () => band.struck.map(({ sound }) => sound.midi);
  let ends: unknown[];
  let parade: Parade;

  beforeEach(() => {
    vi.useFakeTimers();
    ends = [];
    parade = new Parade(programmes, (error) => void ends.push(error));
  });
  afterEach(() => parade.stop());

  it("plays each piece once, at its own pace, without losing a beat between them", async () => {
    await parade.play();
    await wait(12);
    expect(heard()).toEqual([...count(0, 8), ...count(100, 104), ...count(200, 212)]);
    const starts = [0, 8 * paces[0], 8 * paces[0] + 4 * paces[1]];
    const origin = band.struck[0].at;
    for (const { sound, at, now } of band.struck) {
      const index = Math.floor(sound.midi / 100);
      expect(at - origin).toBeCloseTo(starts[index] + (sound.midi % 100) * paces[index], 6);
      expect(at).toBeGreaterThan(now);
    }
    expect(ends).toEqual([undefined]);
    expect([parade.wanted, parade.position(), LiveContext.open.size]).toEqual([false, null, 0]);
  });

  it("sends the first notes of a piece on their way before it calls the next band, which keeps the page busy", async () => {
    await parade.play();
    expect(band.called).toEqual([0, 8]);
    await parade.play(1);
    expect(band.called).toEqual([0, 8, 8 + 4]);
  });

  it("tells which piece is heard, even once the notes of the next one are on their way", async () => {
    await parade.play();
    await wait(0.08 + 6.5 * paces[0]);
    expect(heard()).toContain(100);
    expect(parade.position()).toMatchObject({ index: 0 });
    expect(parade.position()!.step).toBeCloseTo(6.5, 1);
    await wait(2 * paces[0]);
    expect(parade.position()).toMatchObject({ index: 1 });
  });

  it("jumps to another piece, or starts the same one again, and lets go of what was to come", async () => {
    await parade.play();
    await wait(0.3);
    band.struck = [];
    await parade.play(2);
    expect(parade.position()).toMatchObject({ index: 2, step: 0 });
    await wait(12 * paces[2] + 2);
    expect(heard()).toEqual(count(200, 212));
    await parade.play(1);
    await wait(0.1);
    band.struck = [];
    await parade.play(1);
    await wait(4 * paces[1] + 12 * paces[2] + 1);
    expect(heard()).toEqual([...count(100, 104), ...count(200, 212)]);
  });

  it("waits for a band that is late, and says what went wrong with one that cannot come", async () => {
    let arrive = () => {};
    await parade.play();
    band.arrive = () => new Promise((resolve) => (arrive = resolve)); // the third one, called when the second starts
    await wait(8 * paces[0] + 4 * paces[1] + 3);
    expect(heard()).toEqual([...count(0, 8), ...count(100, 104)]);
    expect(parade.wanted).toBe(true);
    arrive();
    await wait(12 * paces[2] + 3);
    expect(heard().slice(-12)).toEqual(count(200, 212));
    for (const { at, now } of band.struck) expect(at).toBeGreaterThan(now);

    ends = [];
    band.arrive = () => Promise.resolve();
    await parade.play(0);
    band.arrive = () => Promise.reject(new Error("offline"));
    await wait(8 * paces[0] + 4 * paces[1] + 3);
    expect(ends).toEqual([new Error("offline")]);
    expect(LiveContext.open.size).toBe(0);
    await expect(parade.play(0)).rejects.toThrow("offline");
    await wait(1);
    expect([parade.wanted, LiveContext.open.size]).toEqual([false, 0]);
  });

  it("lets the piece being heard go to its end before it says that the next one cannot come", async () => {
    await parade.play(0);
    band.arrive = () => Promise.reject(new Error("offline"));
    const over = 0.08 + 8 * paces[0] + 4 * paces[1];
    await wait(over - 0.1);
    expect(heard()).toEqual([...count(0, 8), ...count(100, 104)]);
    expect([parade.wanted, ends]).toEqual([true, []]);
    await wait(2);
    expect([parade.wanted, ends]).toEqual([false, [new Error("offline")]]);
  });

  it("does not mind that a piece it was told to skip cannot come, and calls its band again when someone goes back to it", async () => {
    let fail = () => {};
    const late = () => new Promise<void>((_, reject) => (fail = () => reject(new Error("offline"))));
    // Only the second band, called while the first plays, will not come.
    band.arrive = () => ((band.arrive = late), Promise.resolve());
    await parade.play(0);
    const skipped = parade.play(1);
    band.arrive = () => Promise.resolve();
    await parade.play(2);
    fail();
    await skipped;
    await wait(0.3);
    expect(parade.position()).toMatchObject({ index: 2 });
    band.struck = [];
    await parade.play(1);
    await wait(4 * paces[1] + 12 * paces[2] + 3);
    expect(heard()).toEqual([...count(100, 104), ...count(200, 212)]);
    expect(ends).toEqual([undefined]);
  });

  it("starts a piece once, even when it is asked for twice while its band is on its way", async () => {
    let arrive = () => {};
    band.arrive = () => new Promise((resolve) => (arrive = resolve));
    const asked = [parade.play(2), parade.play(2)];
    arrive();
    await Promise.all(asked);
    expect(band.called).toEqual([0]);
    await wait(12 * paces[2]);
    expect(heard()).toEqual(count(200, 212));
  });

  it("goes where it was asked to, even when the piece before ends in the meantime", async () => {
    await parade.play(0);
    let arrive = () => {};
    band.arrive = () => new Promise((resolve) => (arrive = resolve));
    const asked = parade.play(2);
    await wait(8 * paces[0] + 4 * paces[1] + 3);
    expect(heard()).toEqual(count(0, 8));
    arrive();
    await asked;
    await wait(0.2);
    expect(parade.position()).toMatchObject({ index: 2 });
    expect(heard().filter((midi) => midi >= 100 && midi < 200)).toEqual([]);
  });

  it("sends home the bands nobody waits for: each of them keeps the computer busy", async () => {
    const long = new Parade(Array.from({ length: 8 }, () => ({ piece: village, performance: row(64) })));
    for (const index of [7, 6, 5, 4, 3, 2, 1, 0]) {
      await long.play(index);
      await wait(0.2);
    }
    await wait(1.6);
    // The one that plays, and the next.
    expect(band.outs.filter(({ wired }) => wired).length).toBe(2);
    long.stop();
  });

  it("keeps quiet when it is stopped while the first band tunes up", async () => {
    let arrive = () => {};
    band.arrive = () => new Promise((resolve) => (arrive = resolve));
    const started = parade.play();
    parade.stop();
    arrive();
    await started;
    await wait(3);
    expect(band.struck).toEqual([]);
    expect(LiveContext.open.size).toBe(0);
  });
});
