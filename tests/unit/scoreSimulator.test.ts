import { describe, expect, it } from "vitest";
import { buildExpectedNotes, compareProduced } from "../../src/generation/scoreCompare";
import { simulateParcours, type ProducedNote } from "../../src/generation/scoreSimulator";
import type { AudioGenerator, MusicEvent, MusicScore, Path3D, SoundObject, Terrain, Trigger, Vec3 } from "../../src/core/types";

const TERRAIN: Terrain = { type: "simple_island", radius: 64, heightScale: 10, seed: 1 };
const HIGH = 60;

/** A straight line along x at 10 m/s, well above the hills. */
const path: Path3D = {
  id: "line",
  name: "Line",
  duration: 8,
  mode: "flying",
  speedScale: 1,
  constraints: { maxSpeed: 26, maxAcceleration: 260, maxCurvature: 4, minGroundClearance: 1, maxGroundClearance: 90 },
  interpolation: "hermite",
  points: [
    { t: 0, p: [-40, HIGH, 0], v: [10, 0, 0] },
    { t: 8, p: [40, HIGH, 0], v: [10, 0, 0] }
  ]
};

function stone(position: Vec3, audio: AudioGenerator, trigger: Partial<Trigger> = {}): SoundObject {
  return {
    id: `stone_${position.join("_")}`,
    kind: "stone",
    transform: { position, rotation: [0, 0, 0], scale: [1, 1, 1] },
    field: { shape: "sphere", params: { radius: 3 }, falloff: { distance: { type: "linear" } } },
    trigger: { mode: "peak", threshold: 0.4, cooldown: 0.3, retrigger: true, ...trigger },
    audio,
    mappings: [],
    visual: { model: "rock", color: "#ffffff" }
  };
}

const note: AudioGenerator = { generator: "note", instrument: "piano", baseNote: "A4", duration: 1, velocity: 0.8 };

describe("score simulator", () => {
  it("hears a stone once, as the firefly goes through it", () => {
    const { produced } = simulateParcours(path, [stone([0, HIGH, 0], note)], TERRAIN);
    expect(produced).toHaveLength(1);
    expect(produced[0]).toMatchObject({ midi: 69, noteName: "A4", instrument: "piano", kind: "note" });
    expect(Math.abs(produced[0].time - 4)).toBeLessThanOrEqual(0.041);
  });

  it("stays silent for a stone it only brushes", () => {
    expect(simulateParcours(path, [stone([0, HIGH, 1.6], note)], TERRAIN).produced).toHaveLength(0);
  });

  it("plays a phrase in its own rhythm", () => {
    const phrase: AudioGenerator = { generator: "phrase", instrument: "piano", notes: [{ dt: 0, note: "C4", duration: 0.3 }, { dt: 0.35, note: "E4", duration: 0.3 }, { dt: 0.5, note: "G4", duration: 0.3 }] };
    const { produced } = simulateParcours(path, [stone([0, HIGH, 0], phrase)], TERRAIN);
    expect(produced.map(({ midi }) => midi)).toEqual([60, 64, 67]);
    expect(produced[1].time - produced[0].time).toBeCloseTo(0.35, 6);
    expect(produced[2].time - produced[0].time).toBeCloseTo(0.5, 6);
  });

  it("holds a drone for as long as the firefly is inside", () => {
    const drone: AudioGenerator = { generator: "drone", instrument: "warm_pad", notes: ["D3"], continuous: true };
    const { produced } = simulateParcours(path, [stone([0, HIGH, 0], drone, { mode: "continuous", threshold: 0.2 })], TERRAIN);
    expect(produced.map(({ kind }) => kind)).toEqual(["drone-on", "drone-off"]);
    expect(produced[1].time).toBeGreaterThan(produced[0].time);
  });

  it("hears what live playback hears: never under the ground", () => {
    const buried: Path3D = { ...path, points: path.points.map((point) => ({ ...point, p: [point.p[0], -20, 0] })) };
    expect(simulateParcours(buried, [stone([0, -20, 0], note)], TERRAIN).produced).toHaveLength(0);
  });
});

describe("score comparator", () => {
  const score: MusicScore = {
    id: "score",
    name: "Score",
    tempo: 120,
    duration: 3,
    events: [
      { id: "a", time: 0.5, duration: 0.4, kind: "note", notes: ["C4"], velocity: 0.8, channel: 0, instrument: "piano" },
      { id: "b", time: 1, duration: 0.4, kind: "chord", notes: ["C4", "E4", "G4"], velocity: 0.8, channel: 0, instrument: "piano" },
      {
        id: "c",
        time: 2,
        duration: 0.6,
        kind: "phrase",
        notes: ["A4", "B4"],
        phrase: [
          { dt: 0, note: "A4", duration: 0.2 },
          { dt: 0.45, note: "B4", duration: 0.15 }
        ],
        velocity: 0.8,
        channel: 0,
        instrument: "piano"
      }
    ]
  };
  const heard = (time: number, midi: number): ProducedNote => ({ time, midi, noteName: "", velocity: 0.8, duration: 0.2, instrument: "piano", sourceObjectId: "stone", kind: "note", pitchSemitones: 0 });
  const exact = [heard(0.5, 60), heard(1, 60), heard(1, 64), heard(1, 67), heard(2, 69), heard(2.45, 71)];

  it("expects every note at its written time, phrases included", () => {
    expect(buildExpectedNotes(score).map(({ time, midi }) => [time, midi])).toEqual([[0.5, 60], [1, 60], [1, 64], [1, 67], [2, 69], [2.45, 71]]);
  });

  it("recognises an exact performance", () => {
    expect(compareProduced(score, exact)).toMatchObject({ accuracy: 1, counts: { expected: 6, matched: 6, missing: 0, extra: 0, wrongPitch: 0 } });
  });

  it("tells missing, extra and wrong notes apart", () => {
    const { counts } = compareProduced(score, [...exact.slice(1, 5), heard(2.45, 70), heard(2.8, 50)]);
    expect(counts).toMatchObject({ missing: 1, wrongPitch: 1, extra: 1, matched: 4 });
  });

  it("does not accept a note that comes too late", () => {
    expect(compareProduced(score, [heard(0.7, 60), ...exact.slice(1)]).counts).toMatchObject({ missing: 1, extra: 1 });
  });

  describe("with a drum and a flute at almost the same time, whatever instrument may play", () => {
    /** A drum on every beat with a flute right behind, all but the first `shift` seconds late, and what is heard of them. */
    function duet(shift: number) {
      const beats = Array.from({ length: 40 }, (_, index) => (index === 0 ? 0 : index / 4 + shift));
      const drum = (time: number, index: number): MusicEvent => ({ id: `drum_${index}`, time, duration: 0.1, kind: "percussion", notes: ["C2"], velocity: 0.8, channel: 9, instrument: "woodblock" });
      const flute = (time: number, index: number): MusicEvent => ({ id: `flute_${index}`, time: time + 0.008, duration: 0.2, kind: "note", notes: ["G4"], velocity: 0.8, channel: 0, instrument: "flute" });
      const written: MusicScore = { id: "duet", name: "Duet", tempo: 120, duration: 11, events: beats.flatMap((time, index) => [drum(time, index), flute(time, index)]) };
      const played = beats.flatMap((time): ProducedNote[] => [
        { ...heard(time - 0.015, 0), instrument: "woodblock", kind: "percussion" },
        { ...heard(time - 0.002, 67), instrument: "flute", kind: "phrase" }
      ]);
      return { written, played };
    }

    it("leaves each note to the one that wrote it, at any moment of the song", () => {
      for (let shift = -0.024; shift <= 0.024; shift += 0.004) {
        const { written, played } = duet(shift);
        expect(compareProduced(written, played, { anyInstrument: true }).counts, `${shift}`).toMatchObject({ matched: 80, missing: 0, extra: 0 });
      }
    });

    it("says which one fell silent", () => {
      const { written, played } = duet(0);
      const { missing, extra } = compareProduced(written, played.filter((_, index) => index !== 24), { anyInstrument: true });
      expect(missing.map(({ sourceEventId }) => sourceEventId)).toEqual(["drum_12"]);
      expect(extra).toEqual([]);
    });

    it("still accepts a note that someone gave to another instrument", () => {
      const { written, played } = duet(0);
      const revoiced = played.map((note, index) => (index === 25 ? { ...note, instrument: "violin" as const } : note));
      expect(compareProduced(written, revoiced, { anyInstrument: true }).counts).toMatchObject({ matched: 80, missing: 0, extra: 0 });
      expect(compareProduced(written, revoiced).counts).toMatchObject({ matched: 79, missing: 1, extra: 1 });
    });
  });
});
