import { describe, expect, it } from "vitest";
import { currentTo, islandsOf, journeysIn, tensionOf } from "../../src/compose/journeys";
import {
  chordName, chordNotes, pitchName, chordTones, colorsOf, climb, inChord, isSlash, MODES, natural, scaleOf, scaleUnder, stepName,
  type Chord, type Key
} from "../../src/compose/theory";

const C: Key = { tonic: 0, mode: "major" };
const FIVE: Chord = { degree: 4, borrowed: { root: 7, major: true } };

describe("Lights", () => {
  it("darkens a single note from one light to the next", () => {
    for (let index = 1; index < MODES.length; index++) {
      const [before, after] = [scaleOf(MODES[index - 1]), scaleOf(MODES[index])];
      const moved = before.filter((note, step) => note !== after[step]);
      expect(moved, MODES[index]).toHaveLength(1);
      expect(after.reduce((a, b) => a + b)).toBe(before.reduce((a, b) => a + b) - 1);
    }
  });

  it("climbs from one octave to the next", () => {
    expect(climb(scaleOf("major"), 7)).toBe(12);
    expect(climb(scaleOf("major"), -1)).toBe(-1);
    expect(climb(scaleOf("minor"), -1)).toBe(-2);
  });
});

describe("Chords", () => {
  it("spells notes as musicians write them", () => {
    expect(stepName({ tonic: 5, mode: "minor" }, 2, "en")).toBe("A♭");
    expect(stepName({ tonic: 4, mode: "major" }, 6, "fr")).toBe("Ré♯");
    expect(chordName({ tonic: 9, mode: "minor" }, FIVE, "en")).toBe("E");
    expect(stepName({ tonic: 9, mode: "minor" }, 6, "en", scaleUnder("minor", FIVE))).toBe("G♯");
    expect(chordName({ tonic: 1, mode: "major" }, { degree: 0 }, "fr")).toBe("Ré♭");
  });

  it("names chords and their colours", () => {
    expect(chordName(C, { degree: 5 }, "fr")).toBe("Lam");
    expect(chordName(C, { degree: 4, color: "seventh" }, "en")).toBe("G7");
    expect(chordName(C, { degree: 3, color: "seventh" }, "en")).toBe("Fmaj7");
    expect(chordName(C, { degree: 4, color: "sus4" }, "en")).toBe("Gsus4");
  });

  it("lends the bass of a broken chord to a whole one, in every light", () => {
    for (const mode of MODES) {
      const broken = Array.from({ length: 7 }, (_, degree) => ({ degree })).filter((chord) => isSlash(mode, chord));
      expect(broken, mode).toHaveLength(1);
      for (let degree = 0; degree < 7; degree++) {
        const [bass, ...others] = chordTones(mode, { degree });
        expect(others.every((note) => (note - bass) % 12 !== 6), `${mode} ${degree}`).toBe(true);
      }
    }
    expect(chordName(C, { degree: 6 }, "en")).toBe("G/B");
  });

  it("bends the scale to the notes of a chord from another key", () => {
    expect(scaleUnder("minor", FIVE)[6]).toBe(11);
    expect(scaleUnder("minor", { degree: 4 })).toEqual(scaleOf("minor"));
    expect(inChord("minor", FIVE, 6)).toBe(true);
    expect(chordTones("minor", { ...FIVE, color: "seventh" })).toEqual([7, 11, 14, 17]);
  });

  it("only offers colours that stay in the scale", () => {
    expect(colorsOf("major", { degree: 2 })).toEqual(["seventh", "sus4"]);
    expect(colorsOf("major", { degree: 0 })).toEqual(["seventh", "ninth", "sus2", "sus4"]);
  });

  it("welcomes back a borrowed chord its scale already holds", () => {
    expect(natural("major", FIVE)).toEqual({ degree: 4 });
    expect(natural("minor", FIVE)).toEqual(FIVE);
  });
});

describe("Journeys", () => {
  it("rests at home and pulls the most just before coming back", () => {
    for (const mode of MODES) {
      expect(tensionOf(mode, { degree: 0 })).toBe(0);
      for (const { chord, tension } of islandsOf(mode)) {
        if (chord.degree || chord.borrowed) expect(tension, `${mode} ${JSON.stringify(chord)}`).toBeGreaterThan(0);
        expect(tension).toBeLessThanOrEqual(1);
      }
    }
    const [vi, IV, V] = [5, 3, 4].map((degree) => tensionOf("major", { degree }));
    expect(vi).toBeLessThan(IV);
    expect(IV).toBeLessThan(V);
  });

  it("puts brighter chords further towards the light", () => {
    const light = Object.fromEntries(islandsOf("major").map(({ chord, light }) => [chordName(C, chord, "en"), light]));
    expect(light["A♭"]).toBeLessThan(light["B♭"]);
    expect(light["F"]).toBeLessThan(light["C"]);
    expect(light["C"]).toBeLessThan(light["G"]);
  });

  it("carries a tense chord home", () => {
    const pulls = islandsOf("major").map(({ chord }) => ({ chord, pull: currentTo("major", { degree: 4 }, chord) }));
    expect(pulls.sort((a, b) => b.pull - a.pull)[0].chord).toEqual({ degree: 0 });
  });

  it("knows routes for every light, all of them on the map", () => {
    for (const mode of MODES) {
      const journeys = journeysIn(mode);
      expect(journeys.length).toBeGreaterThan(5);
      for (const { chords } of journeys) expect([4, 8]).toContain(chords.length);
    }
  });
});

describe("Composer note names", () => {
  it("spells played pitches across octaves, modes and borrowed harmonies", () => {
    for (const mode of MODES) {
      for (let tonic = 0; tonic < 12; tonic++) {
        scaleOf(mode).forEach((pitch, step) => {
          expect(pitchName({ tonic, mode }, 60 + tonic + pitch, "fr")).toBe(stepName({ tonic, mode }, step, "fr"));
        });
      }
    }
    expect(pitchName({ tonic: 9, mode: "minor" }, 68, "en", FIVE)).toBe("G♯");
    expect(pitchName({ tonic: 5, mode: "minor" }, 68, "fr")).toBe("La♭");
  });

  it("names the notes actually in the chord, including suspensions and added tones", () => {
    expect(chordNotes(C, { degree: 4, color: "sus4" }, "fr")).toEqual(["Sol", "Do", "Ré"]);
    expect(chordNotes(C, { degree: 4, color: "seventh" }, "en")).toEqual(["G", "B", "D", "F"]);
    expect(chordNotes({ tonic: 9, mode: "minor" }, FIVE, "fr")).toEqual(["Mi", "Sol♯", "Si"]);
  });
});
