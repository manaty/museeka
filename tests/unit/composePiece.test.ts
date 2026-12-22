import { describe, expect, it } from "vitest";
import { melodyOf, turned } from "../../src/compose/melody";
import { readRing, readTheme } from "../../src/compose/notation";
import { perform, rehearse, voicings, passages, CYMBAL } from "../../src/compose/perform";
import { editSection, fit, layersOf, readPiece, RINGS, setMeter, type Cell, type Piece } from "../../src/compose/piece";
import { barOf, METERS, RHYTHMS, spread, weightOf } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { chordTones, MODES } from "../../src/compose/theory";
import { dance, hopsOf, hush, merge, split, stretch, themeOf } from "../../src/compose/theme";

const pieces = SCENES.map((id) => startPiece(id, id));
const blank = (change: Partial<Piece> = {}) => fit({ ...startPiece("blank", "Test"), ...change });
const steps = (theme: Array<{ step: number }>) => theme.map(({ step }) => step);

describe("Rhythms", () => {
  it("spreads hits as evenly as it can", () => {
    expect(spread(4, 16).flatMap((hit, step) => (hit ? [step] : []))).toEqual([0, 4, 8, 12]);
    expect(spread(3, 8).flatMap((hit, step) => (hit ? [step] : []))).toEqual([0, 3, 6]);
    expect(spread(0, 16).some(Boolean)).toBe(false);
  });

  it("only offers rhythms that fill their bars", () => {
    for (const meter of METERS) {
      for (const span of [1, 2] as const) {
        for (const rhythm of RHYTHMS[meter][span]) {
          expect(rhythm.reduce((sum, length) => sum + Math.abs(length), 0), `${meter} ${rhythm}`).toBe(barOf(meter) * span);
        }
      }
    }
  });
});

describe("Hops", () => {
  const hops = hopsOf(readTheme("4:0 4:- 8:4"), 16);

  it("fills the gaps of a theme with silent hops, and back", () => {
    expect(hops.map(({ length, step }) => [length, step])).toEqual([[4, 0], [4, null], [8, 4]]);
    expect(themeOf(hops)).toEqual(readTheme("4:0 4:- 8:4"));
  });

  it("cuts, joins, stretches and silences hops without losing time", () => {
    const changes = [split(hops, 2, "4/4"), split(hops, 0, "4/4"), merge(hops, 0), stretch(hops, 1, 6), stretch(hops, 1, 40), hush(hops, 1), hush(hops, 2)];
    for (const next of changes) {
      expect(next.reduce((sum, { length }) => sum + length, 0)).toBe(16);
      next.forEach(({ at }, index) => expect(at).toBe(index ? next[index - 1].at + next[index - 1].length : 0));
    }
    expect(split(hops, 0, "4/4").slice(0, 2)).toEqual([{ at: 0, length: 2, step: 0 }, { at: 2, length: 2, step: 1 }]);
    expect(split(hopsOf(readTheme("12:0"), 12), 0, "6/8").map(({ length }) => length)).toEqual([6, 6]);
  });

  it("keeps the shape of a line when its rhythm changes", () => {
    expect(steps(dance(readTheme("8:0 8:4"), [4, 4, 8]))).toEqual([0, 2, 4]);
    expect(dance([], [4, -4, 8])).toEqual(readTheme("4:0 4:- 8:0"));
  });
});

describe("Constellations", () => {
  const section = { ...blank().sections[0], theme: readTheme("4:0 4:2 8:4") };
  const turn = (cell: Partial<Cell>) => turned(section, { shift: 0, ...cell }, 16);

  it("raises, mirrors, reverses and silences a theme", () => {
    expect(steps(turn({ shift: 2 }))).toEqual([2, 4, 6]);
    expect(steps(turn({ mirror: true }))).toEqual([4, 2, 0]);
    expect(turn({ backward: true })).toEqual(readTheme("8:4 4:2 4:0"));
    expect(turn({ rest: true })).toEqual([]);
  });

  it("undoes itself when done twice", () => {
    const twice = (cell: Partial<Cell>) => turned({ ...section, theme: turn(cell) }, { shift: 0, ...cell }, 16);
    expect(twice({ mirror: true })).toEqual(section.theme);
    expect(twice({ backward: true })).toEqual(section.theme);
  });

  it("ends an answer at home and a question away from it", () => {
    const sing = (ending: Cell["ending"]) => {
      const piece = editSection(blank(), 0, () => ({ theme: section.theme, path: [{ shift: 0, ending }] }));
      return melodyOf(piece, piece.sections[0]).filter(({ cell }) => cell === 0).at(-1)!;
    };
    expect(sing("answer").step % 7).toBe(0);
    expect(sing("question").step % 7).not.toBe(0);
    expect(sing("answer").at + sing("answer").length).toBe(16);
  });
});

describe("Melody", () => {
  it("lands the notes that last on their chord, and lets them clash without the magnet", () => {
    const chords = [{ degree: 0 }, { degree: 3 }, { degree: 4 }, { degree: 0 }];
    const drawn = editSection(blank(), 0, () => ({ chords, theme: readTheme("8:1 8:6") }));
    const inTune = (piece: Piece) =>
      melodyOf(piece, piece.sections[0]).every(({ at, semitones }) => {
        const notes = chordTones(piece.mode, piece.sections[0].chords[Math.floor(at / 16)]).map((note) => note % 12);
        return notes.includes(((semitones % 12) + 12) % 12);
      });
    expect(inTune(drawn)).toBe(true);
    expect(inTune({ ...drawn, magnet: false })).toBe(false);
  });

  it("gives the magnet the last word: an answer over a chord without home rests beside it, on that chord", () => {
    const answer = editSection(blank(), 0, () => ({ chords: Array.from({ length: 4 }, () => ({ degree: 4 })), theme: readTheme("8:4 8:1"), path: Array.from({ length: 4 }, () => ({ shift: 0, ending: "answer" as const })) }));
    const last = (piece: Piece) => melodyOf(piece, piece.sections[0]).at(-1)!.step;
    expect(last({ ...answer, magnet: false })).toBe(0);
    expect(Math.abs(last(answer))).toBe(1);
  });

  it("keeps a sigh: a short clash that slides into the chord", () => {
    const piece = editSection(blank(), 0, () => ({ theme: readTheme("4:3 12:2") }));
    expect(steps(melodyOf(piece, piece.sections[0]).slice(0, 2))).toEqual([3, 2]);
  });
});

describe("Starting pieces", () => {
  it("are complete, and survive being saved", () => {
    for (const piece of pieces) {
      const saved = readPiece(JSON.parse(JSON.stringify(piece)));
      expect(saved, piece.name).toEqual(piece);
      for (const id of RINGS) expect(piece.wheel[id], `${piece.name} ${id}`).toHaveLength(barOf(piece.meter));
      for (const section of piece.sections) {
        const size = section.span * barOf(piece.meter);
        const last = section.theme.at(-1)!;
        expect(last.at + last.length, piece.name).toBeLessThanOrEqual(size);
        expect(section.path).toHaveLength(section.chords.length / section.span);
      }
    }
  });

  it("refuse what is not a piece", () => {
    expect(readPiece({ hello: "world" })).toBeNull();
    expect(readPiece({ ...pieces[0], tempo: 5000 })).toBeNull();
    expect(readPiece(null)).toBeNull();
    // A passage that leads nowhere, and a band where one plays twice while another is missing.
    const [first, second] = pieces[0].parts;
    expect(readPiece({ ...pieces[0], tide: [{ section: pieces[0].sections.length, level: 1 }] })).toBeNull();
    expect(readPiece({ ...pieces[0], parts: pieces[0].parts.map((part) => (part === second ? first : part)) })).toBeNull();
  });
});

describe("Performance", () => {
  it("plays every part inside the piece, within the reach of its instrument", () => {
    const reach = { pad: [52, 78], bass: [29, 60], cascade: [38, 108], melody: [45, 96], counter: [48, 96], drums: [36, 76] };
    for (const piece of pieces) {
      const { sounds, length } = perform(piece);
      expect(length).toBe(passages(piece).at(-1));
      for (const { part, at, length: lasts, midi, velocity } of sounds) {
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at + lasts, `${piece.name} ${part}`).toBeLessThanOrEqual(length + 8);
        expect(midi, `${piece.name} ${part}`).toBeGreaterThanOrEqual(reach[part][0]);
        expect(midi, `${piece.name} ${part}`).toBeLessThanOrEqual(reach[part][1]);
        expect(velocity).toBeGreaterThan(0);
        expect(velocity).toBeLessThanOrEqual(1);
      }
    }
  });

  it("lets the tide decide who plays", () => {
    const piece = { ...pieces[0], tide: [{ section: 0, level: 2 }, { section: 0, level: 6 }] };
    const { sounds, length } = perform(piece);
    const heard = (from: number, to: number) => new Set(sounds.filter(({ at }) => at >= from && at < to).map(({ part }) => part));
    expect([...heard(0, length / 2)].sort()).toEqual(layersOf(piece).slice(0, 2).map(({ id }) => id).sort());
    expect(heard(length / 2, length).size).toBe(6);
    expect(sounds.some(({ midi, part, at }) => part === "drums" && midi === CYMBAL && at === length / 2)).toBe(true);
  });

  it("plays the same notes every time, in the order they are heard", () => {
    for (const piece of pieces) {
      const { sounds } = perform(piece);
      expect(sounds).toEqual(perform(piece).sounds);
      expect(sounds.every(({ at }, index) => index === 0 || at >= sounds[index - 1].at), piece.name).toBe(true);
    }
  });

  it("never strikes the same drum twice at once, not even to announce what comes", () => {
    for (const piece of pieces) {
      const rising = { ...piece, wheel: { ...piece.wheel, bright: piece.wheel.bright.map(() => 1), low: piece.wheel.low.map(() => 1) }, tide: [{ section: 0, level: 5 }, { section: 0, level: 6 }] };
      const struck = perform({ ...rising, parts: rising.parts.map((part) => ({ ...part, on: true })) }).sounds.filter(({ part }) => part === "drums").map(({ at, midi }) => `${at} ${midi}`);
      expect(struck.length).toBeGreaterThan(0);
      expect(new Set(struck).size, piece.name).toBe(struck.length);
    }
  });

  it("plays a line drawn out of reach where it can be heard, on the same notes", () => {
    for (const step of [-28, 28]) {
      const drawn = editSection(blank({ tonic: 11, magnet: false }), 0, () => ({ theme: [{ at: 0, length: 16, step }], path: [{ shift: Math.sign(step) * 7 }] }));
      for (const voice of ["cello", "musicbox"] as const) {
        const piece = { ...drawn, parts: drawn.parts.map((part) => (part.id === "melody" ? { ...part, voice } : part)) };
        const { midi } = rehearse(piece, 0).sounds.find(({ part }) => part === "melody")!;
        expect(midi).toBeGreaterThanOrEqual(12);
        expect(midi).toBeLessThanOrEqual(120);
        expect(midi % 12).toBe(11);
      }
    }
  });

  it("moves from chord to chord by small steps", () => {
    for (const piece of pieces) {
      for (const section of piece.sections) {
        const shapes = voicings(piece, section);
        for (let index = 1; index < shapes.length; index++) {
          const [low, high] = [shapes[index - 1], shapes[index]].map((shape) => shape.reduce((a, b) => a + b, 0) / shape.length);
          expect(Math.abs(high - low), piece.name).toBeLessThan(5);
        }
      }
    }
  });

  it("holds chords until the wheel strikes them", () => {
    const chords = (piece: Piece) => rehearse(piece, 0).sounds.filter(({ part }) => part === "pad").length;
    expect(chords(blank())).toBe(4 * 3);
    expect(chords(blank({ wheel: { ...blank().wheel, chords: readRing("X.....X.....X...") } }))).toBe(4 * 3 * 3);
  });

  it("leans on the first beat", () => {
    for (const meter of METERS) {
      for (let step = 1; step < barOf(meter); step++) expect(weightOf(meter, step)).toBeLessThan(weightOf(meter, 0));
    }
  });

  it("stays playable in every light, meter and counter-melody", () => {
    for (const piece of pieces) {
      for (const meter of METERS) {
        for (const mode of MODES) {
          for (const counter of ["thread", "shadow", "echo"] as const) {
            const { sounds } = perform({ ...setMeter(piece, meter), mode, counter });
            expect(sounds.every(({ midi, at, length }) => Number.isInteger(midi) && at >= 0 && length > 0)).toBe(true);
          }
        }
      }
    }
  });
});

describe("Changing the meter", () => {
  it("keeps the first beat and the order of the notes", () => {
    for (const piece of pieces) {
      for (const meter of METERS) {
        const next = setMeter(piece, meter);
        expect(readPiece(next), `${piece.name} ${meter}`).toEqual(next);
        for (const { theme, span } of next.sections) {
          theme.forEach(({ at, length }, index) => {
            expect(length).toBeGreaterThan(0);
            expect(at + length).toBeLessThanOrEqual(theme[index + 1]?.at ?? span * barOf(meter));
          });
        }
      }
    }
  });
});
