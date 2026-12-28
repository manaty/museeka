import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GESTURES, type Gesture } from "../../src/compose/advice";
import { passages, perform } from "../../src/compose/perform";
import { cellSize, editSection, layBare, layersOf, readPiece, WORLDS, writeNotes, type Piece } from "../../src/compose/piece";
import { barOf } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { chordTones, MODES } from "../../src/compose/theory";
import { trace, type ThemeNote } from "../../src/compose/theme";
import { during } from "../../src/compose/tide";
import { PARTS } from "../../src/compose/voices";
import { passageAt, presenceIn, programmeIn, sameMoment, sample } from "../../src/studio/compose/listening";
import { aim, courseIn, glide, seatOf, type Look } from "../../src/studio/world/camera";
import { handlesIn } from "../../src/studio/world/handles";
import { calledTo, echoOf, move, rhythmsOf, rungOf, shine, sourceOf } from "../../src/studio/world/hands";
import { Landscape, lift } from "../../src/studio/world/landscape";
import { closing, placeAt, reach, seen, type Lens } from "../../src/studio/world/lens";
import { Pace } from "../../src/studio/world/pace";
import { rungsOf, scoreOf } from "../../src/studio/world/score";
import { Signs } from "../../src/studio/world/signs";

const pieces = SCENES.map((id) => startPiece(id, id));
const village = startPiece("village", "Village");
const ocean = startPiece("ocean", "Ocean");
const LOOKS: Array<Gesture | null> = [null, ...GESTURES];
const PAGES = { computer: { width: 1280, height: 740 }, phone: { width: 390, height: 700 }, lying: { width: 844, height: 330 } };

/** Looks at a passage the way the page does. */
function lookAt(piece: Piece, gesture: Gesture | null, passage: number, step = passages(piece)[passage]): Look {
  const start = passages(piece)[passage];
  return { gesture, passage, step, cell: [start, start + cellSize(piece, piece.sections[piece.tide[passage].section])] };
}

describe("The lens", () => {
  const flat: Lens = { step: 40, x: 500, y: 400, scale: 12, rise: 200, curve: 0 };
  const round: Lens = { ...flat, curve: closing(256, 12) };

  it("finds again the place it shows, flat or round", () => {
    for (const lens of [flat, round, { ...flat, curve: round.curve / 9 }]) {
      for (const step of [0, 31.5, 40, 77]) {
        for (const height of [-0.3, 0, 0.9, 1.7]) {
          const place = placeAt(lens, seen(lens, step, height));
          expect(place.step).toBeCloseTo(step, 6);
          expect(place.height).toBeCloseTo(height, 6);
        }
      }
    }
  });

  it("closes a land on itself, and sees each place of it once", () => {
    const [here, there] = [seen(round, 10, 0.5), seen(round, 10 + 256, 0.5)];
    expect(there.x).toBeCloseTo(here.x, 6);
    expect(there.y).toBeCloseTo(here.y, 6);
    expect(reach(round, 1000)).toBeCloseTo(128, 6);
    // A land that is almost flat shows as much as a flat one.
    expect(reach({ ...flat, curve: 1e-4 }, 1000) / reach(flat, 1000)).toBeCloseTo(1, 2);
  });
});

describe("The camera", () => {
  it("keeps the sun and the wheel in the picture, whatever the page and the gesture", () => {
    for (const piece of pieces) {
      const score = scoreOf(piece);
      for (const [page, frame] of Object.entries(PAGES)) {
        for (const gesture of LOOKS) {
          for (const mode of MODES) {
            const { lens, sun, wheel } = aim(score, { mode, tempo: piece.tempo }, lookAt(piece, gesture, 0), frame);
            const name = `${piece.name} ${page} ${gesture} ${mode}`;
            for (const number of [...Object.values(lens), wheel.x, wheel.y, wheel.radius]) expect(number, name).toEqual(expect.any(Number));
            expect(Object.values(lens).every(Number.isFinite) && lens.scale > 0 && lens.rise > 0, name).toBe(true);
            expect(sun.x > 0 && sun.x < frame.width && sun.y > 0 && sun.y < frame.height, `sun ${name}`).toBe(true);
            if (gesture === null) expect(wheel.x + wheel.radius < frame.width && wheel.y + wheel.radius < frame.height + 12, `wheel ${name}`).toBe(true);
          }
        }
      }
    }
  });

  it("gives each light and each speed its own seat", () => {
    const course = courseIn(PAGES.computer, false);
    const heights = MODES.map((mode) => seatOf(course, mode, 80).y);
    expect([...heights].sort((a, b) => a - b)).toEqual(heights);
    expect(new Set(heights).size).toBe(MODES.length);
    expect(seatOf(course, "major", 140).x).toBeGreaterThan(seatOf(course, "major", 60).x);
  });

  it("shows a whole theme where it is written, with room for a finger between two notes", () => {
    for (const piece of pieces) {
      const score = scoreOf(piece);
      const look = lookAt(piece, "theme", 0);
      const { lens } = aim(score, piece, look, PAGES.computer);
      const [from, to] = [seen(lens, look.cell[0], 1), seen(lens, look.cell[1], 1)];
      expect(from.x > 0 && to.x < PAGES.computer.width, piece.name).toBe(true);
      expect(lens.rise * (lift(1) - lift(0)), piece.name).toBeGreaterThanOrEqual(11);
    }
  });

  it("goes the shorter way round the loop, and gets there", () => {
    const score = scoreOf(ocean);
    const shot = (step: number, gesture: Gesture | null = null) => aim(score, ocean, lookAt(ocean, gesture, 0, step), PAGES.computer);
    const [end, start] = [shot(score.total - 4), shot(4)];
    const half = glide(end, start, 0.5, score.total);
    expect(half.lens.step).toBeGreaterThan(end.lens.step);
    expect(half.lens.step - end.lens.step).toBeLessThan(score.bar);
    let moving = end;
    for (let image = 0; image < 200; image++) moving = glide(moving, shot(4, "loop"), 0.1, score.total);
    expect(moving.bend).toBe(1);
    expect(moving.lens.curve).toBeCloseTo(closing(score.total, moving.lens.scale), 8);
  });
});

describe("What a piece puts in its land", () => {
  it("is a hill for each bar and a bird for each note of the melody", () => {
    for (const piece of pieces) {
      const { hills, melody, total, bar, starts, levels, layers } = scoreOf(piece);
      const { sounds, length } = perform({ ...piece, tide: piece.tide.map((passage) => ({ ...passage, level: layers.length })) });
      expect(total).toBe(length);
      expect(hills).toHaveLength(total / bar);
      expect(starts).toEqual(passages(piece));
      expect(levels.every((level) => level >= 1 && level <= layers.length)).toBe(true);
      const sung = sounds.filter(({ part }) => part === "melody").map(({ at }) => at).sort((a, b) => a - b);
      expect(melody.map(({ at }) => at), piece.name).toEqual(sung);
    }
  });

  it("puts home at the foot of the ladder, and each chord on its own rung", () => {
    for (const mode of MODES) {
      const rungs = rungsOf(mode);
      expect(rungs[0].degree, mode).toBe(0);
      rungs.forEach((chord, rung) => expect(rungOf(mode, chord), mode).toBe(rung));
    }
    expect(scoreOf(village).hills.filter(({ chord }) => chord.degree === 0).every(({ tension }) => tension === 0)).toBe(true);
  });

  it("knows where each bird is written, even backwards or upside down", () => {
    for (const piece of pieces) {
      for (const bird of scoreOf(piece).melody) {
        const { notes, index } = sourceOf(piece, bird);
        const { backward } = piece.sections[bird.section].path[bird.cell];
        const size = cellSize(piece, piece.sections[bird.section]);
        const { at, length } = notes[index];
        const start = passages(piece)[bird.passage] + bird.cell * size;
        expect(bird.at, piece.name).toBe(start + (backward ? size - at - length : at));
      }
    }
  });
});

describe("A hand on the land", () => {
  const chordsOf = (piece: Piece, passage: number) => piece.sections[piece.tide[passage].section].chords;

  it("raises a hill rung by rung, up to the last, and brings it back as it was", () => {
    const hold = { kind: "hill", passage: 0, bar: 1 } as const;
    const rungs = rungsOf(village.mode);
    const from = rungOf(village.mode, chordsOf(village, 0)[1]);
    for (let by = -20; by <= 20; by++) {
      const moved = move(village, hold, by);
      expect(rungOf(village.mode, chordsOf(moved, 0)[1])).toBe(Math.max(0, Math.min(rungs.length - 1, from + by)));
      expect(chordsOf(moved, 0).filter((_, bar) => bar !== 1)).toEqual(chordsOf(village, 0).filter((_, bar) => bar !== 1));
    }
    expect(move(village, hold, 0)).toEqual(village);
  });

  it("leads a bird the way it goes, never the other way", () => {
    let [asked, answered] = [0, 0];
    for (const piece of pieces) {
      const { melody } = scoreOf(piece);
      const known = new Set<string>();
      for (const [index, bird] of melody.entries()) {
        const same = `${bird.section} ${during(piece, bird.passage).mode} ${bird.cell} ${bird.note}`;
        if (known.has(same)) continue;
        known.add(same);
        for (const by of [1, -1, -4]) {
          const moved = move(piece, { kind: "bird", bird }, by);
          const flight = scoreOf(moved).melody;
          const way = flight[index].step - bird.step;
          expect(flight).toHaveLength(melody.length);
          expect(way === 0 || Math.sign(way) === Math.sign(by), `${piece.name} ${index} ${by}`).toBe(true);
          expect(Math.abs(way - by), `${piece.name} ${index} ${by}`).toBeLessThanOrEqual(Math.abs(by) + 1);
          if (way === 0) expect(moved).toBe(piece);
          asked++;
          answered += way === 0 ? 0 : 1;
        }
        expect(move(piece, { kind: "bird", bird }, 0)).toBe(piece);
      }
    }
    // Only the last word of an answer holds on to home.
    expect(answered / asked).toBeGreaterThan(0.93);
  });

  it("moves one bird of a mirrored group, and leaves its neighbours alone", () => {
    const theme: ThemeNote[] = [0, 2, 4, 1].map((step, index) => ({ at: index * 4, length: 4, step }));
    const piece = editSection({ ...village, magnet: false }, 0, () => ({ span: 1, theme, path: [{ shift: 0 }, { shift: 0, mirror: true }, { shift: 0 }, { shift: 0 }] }));
    const flight = (each: Piece) => scoreOf(each).melody.filter(({ passage, cell }) => passage === 0 && cell === 1).map(({ step }) => step);
    expect(flight(piece)).toEqual([4, 2, 0, 3]);
    const lowest = scoreOf(piece).melody.find(({ cell, note }) => cell === 1 && note === 2)!;
    expect(flight(move(piece, { kind: "bird", bird: lowest }, -2))).toEqual([4, 2, -2, 3]);
    expect(flight(move(piece, { kind: "bird", bird: lowest }, 1))).toEqual([4, 2, 1, 3]);
  });

  it("wakes at least one part with the water, and never more than there are", () => {
    for (const by of [-9, -1, 1, 9]) {
      const { level } = move(village, { kind: "water", passage: 1 }, by).tide[1];
      expect(level).toBe(Math.max(1, Math.min(layersOf(village).length, village.tide[1].level + by)));
    }
  });

  it("goes through every rhythm as the wheel turns, and comes back to the first", () => {
    for (const piece of pieces) {
      const { list, at } = rhythmsOf(piece);
      const wheels = list.map((_, by) => JSON.stringify(move(piece, { kind: "wheel", passage: 0 }, by).wheel));
      expect(new Set(wheels).size).toBe(list.length);
      expect(wheels[0]).toBe(JSON.stringify(piece.wheel));
      expect(rhythmsOf(move(piece, { kind: "wheel", passage: 0 }, 1)).at, piece.name).toBe(list[at].id === null ? 0 : (at + 1) % list.length);
    }
  });

  it("gives a passage its own light when it has one, and every passage the same speed", () => {
    const apart = ocean.tide.findIndex(({ mode }) => mode);
    const shone = shine(ocean, apart, "lydian", 96);
    expect(shone.mode).toBe(ocean.mode);
    expect(shone.tide[apart].mode).toBe("lydian");
    expect(shone.tempo).toBe(96);
    const whole = shine(ocean, 0, "minor", 60);
    expect([whole.mode, whole.tide[apart].mode, whole.tempo]).toEqual(["minor", ocean.tide[apart].mode, 60]);
  });

  it("shows where the chord before wants to go: home, from the edge of the world", () => {
    const piece = editSection({ ...village, mode: "major" }, 0, ({ chords }) => ({ chords: chords.map((_, bar) => ({ degree: bar === 0 ? 4 : 0 })) }));
    const called = calledTo(piece, 0, 1);
    expect(called[rungOf("major", { degree: 0 })]).toBe(true);
    expect(called.filter(Boolean).length).toBeLessThan(called.length);
  });
});

describe("The handles of a land", () => {
  // The other gestures have the handles of the whole land.
  const all = pieces.flatMap((piece) =>
    ([null, "theme", "stars"] as const).flatMap((gesture) =>
      [0, piece.tide.length - 1].map((passage) => ({ piece, gesture, passage, name: `${piece.name} ${gesture} ${passage}`, handles: handlesIn(piece, scoreOf(piece), gesture, passage, null) }))
    )
  );

  it("each have a name, a value within their course, and words for it", () => {
    for (const { handles, name } of all) {
      expect(new Set(handles.map(({ id }) => id)).size, name).toBe(handles.length);
      for (const { id, label, text, value, low, high, step, height } of handles) {
        expect(Boolean(label && text), `${name} ${id}`).toBe(true);
        expect(value >= low && value <= high, `${name} ${id}: ${low} ${value} ${high}`).toBe(true);
        expect(Number.isFinite(step) && Number.isFinite(height), `${name} ${id}`).toBe(true);
      }
    }
  });

  it("answer to one notch up or down, with a piece that can be kept and something to hear", () => {
    for (const { piece, gesture, passage, name, handles } of all) {
      for (const { id, grip, value, low, high } of handles) {
        if (grip.kind === "sun") continue;
        for (const by of [1, -1]) {
          const moved = move(piece, grip, by);
          const after = handlesIn(moved, scoreOf(moved), gesture, passage, null).find((each) => each.id === id)!;
          expect(readPiece(moved), `${name} ${id}`).toEqual(moved);
          expect(after.value >= after.low && after.value <= after.high, `${name} ${id}`).toBe(true);
          if (grip.kind !== "wheel" && after.value !== value) expect(Math.sign(after.value - value), `${name} ${id}`).toBe(by);
          if (grip.kind !== "wheel" && grip.kind !== "bird" && value + by >= low && value + by <= high) expect(after.value, `${name} ${id}`).toBe(value + by);
        }
        const { from, steps, parts, ...echo } = echoOf(piece, grip);
        expect(echo.passage, `${name} ${id}`).toBe(passage);
        const heard = sample(during(piece, passage), piece.tide[passage].section, from, from + steps, parts);
        if (piece.name !== "blank") expect(heard.length, `${name} ${id}`).toBeGreaterThan(0);
      }
    }
  });

  it("can still be touched in a piece whose file leaves every part out", () => {
    const mute = readPiece({ ...village, parts: village.parts.map((part) => ({ ...part, on: false })) })!;
    for (const { value, low, high, grip } of handlesIn(mute, scoreOf(mute), null, 0, null)) {
      expect(value >= low && value <= high).toBe(true);
      expect(echoOf(mute, grip).passage).toBe(0);
    }
    expect(move(mute, { kind: "water", passage: 0 }, 3).tide[0].level).toBe(1);
  });
});

describe("A theme drawn in one stroke", () => {
  const theme: ThemeNote[] = [0, 4, 8, 12].map((at) => ({ at, length: 4, step: 0 }));

  it("lifts every note the stroke crosses, to the height it has there", () => {
    const drawn = trace(theme, { at: 0, step: 0 }, { at: 16, step: 8 });
    expect(drawn.theme.map(({ step }) => step)).toEqual([1, 3, 5, 7]);
    expect(drawn.touched).toBe(3);
    expect(trace(theme, { at: 16, step: 8 }, { at: 0, step: 0 }).theme).toEqual(drawn.theme);
  });

  it("only touches the note under a still hand, and says when nothing changes", () => {
    expect(trace(theme, { at: 5, step: 3 }, { at: 5, step: 3 })).toMatchObject({ under: 1, touched: 1, theme: [{ step: 0 }, { step: 3 }, { step: 0 }, { step: 0 }] });
    expect(trace(theme, { at: 5, step: 0 }, { at: 5, step: 0 })).toEqual({ theme, under: 1, touched: -1 });
    expect(trace(theme, { at: 30, step: 4 }, { at: 31, step: 4 })).toEqual({ theme, under: -1, touched: -1 });
  });

  it("is written in the theme, or apart in one of its appearances, and heard bare", () => {
    const { theme } = village.sections[0];
    const lifted = theme.map((note) => ({ ...note, step: 3 }));
    expect(writeNotes(village, 0, null, lifted).sections[0].theme).toEqual(lifted);
    const apart = writeNotes(village, 0, 1, lifted);
    expect([apart.sections[0].theme, apart.sections[0].path[1].own]).toEqual([theme, lifted]);
    expect(layBare(apart, 0, 1).sections[0].path[1]).toEqual({ shift: 0, own: lifted });
    expect(layBare(village, 0, null).sections[0].path[0]).toEqual({ shift: 0 });
    expect(layBare(village, 0, null).sections[0].path.slice(1)).toEqual(village.sections[0].path.slice(1));
  });
});

describe("What is heard in a land", () => {
  const starts = passages(ocean);
  const apart = ocean.tide.findIndex(({ mode }) => mode);

  it("is the passage under the hand, in its own light", () => {
    const { performance, piece } = programmeIn(ocean, "journey", apart);
    expect(piece.mode).toBe(ocean.tide[apart].mode);
    expect(performance.length).toBe(starts[apart + 1] - starts[apart]);
    const lit = during(ocean, apart);
    const [chord] = ocean.sections[ocean.tide[apart].section].chords;
    const pitches = (midis: number[]) => new Set(midis.map((midi) => midi % 12));
    const opening = performance.sounds.filter(({ part, at }) => part === "pad" && at < barOf(ocean.meter)).map(({ midi }) => midi);
    expect(pitches(opening)).toEqual(pitches(chordTones(lit.mode, chord).map((semitones) => lit.tonic + semitones + 60)));
  });

  it("wakes the parts of the tide, and those a hand shapes", () => {
    for (const gesture of LOOKS) {
      const present = presenceIn(ocean, gesture, 0);
      const { performance } = programmeIn(ocean, gesture, 0);
      const whole = gesture === null || gesture === "tide" || gesture === "loop";
      for (const part of PARTS) {
        const heard = performance.sounds.some((sound) => sound.part === part && (!whole || sound.at < starts[1]));
        if (heard) expect(present(part, 0), `${gesture} ${part}`).toBeGreaterThan(0);
        if (whole) expect(present(part, 0) > 0, `${gesture} ${part}`).toBe(ocean.tide[0].level > layersOf(ocean).findIndex(({ id }) => id === part) && layersOf(ocean).some(({ id }) => id === part));
      }
    }
  });

  it("goes on at the same moment when a hand comes closer, then steps back", () => {
    const step = starts[apart] + 5;
    const near = sameMoment(ocean, step, ocean.tide[apart].section, [null, "journey"], apart);
    expect(near).toBe(5);
    expect(sameMoment(ocean, near, ocean.tide[apart].section, ["journey", null], apart)).toBe(step);
    expect(passageAt(ocean, step)).toBe(apart);
  });
});

describe("The pace of the pictures", () => {
  /** Some seconds on a machine: what a picture costs the script and each dot costs the painting, and how often the screen can change. */
  function machine({ script = 0.004, dots = 0.002, screen = 1 / 60 }) {
    const pace = new Pace(2);
    let [seconds, images] = [0, 0];
    for (let waited = screen; seconds < 12; waited += screen, seconds += screen) {
      if (!pace.due(waited)) continue;
      const busy = script + dots * pace.density ** 2;
      const late = Math.max(waited, Math.ceil(busy / screen) * screen);
      pace.learn(late, script);
      seconds += late - waited;
      waited = 0;
      if (seconds > 8) images++;
    }
    return { density: pace.density, rate: Math.round(images / 4) };
  }

  it("changes nothing on a machine that follows", () => {
    expect(machine({})).toEqual({ density: 2, rate: 60 });
  });

  it("paints fewer dots when they are what takes time", () => {
    const { density, rate } = machine({ dots: 0.008 });
    expect(density).toBeLessThan(2);
    expect(rate).toBeGreaterThanOrEqual(30);
  });

  it("gives the dots back when the screen itself is slow", () => {
    expect(machine({ screen: 1 / 30 })).toEqual({ density: 2, rate: 30 });
  });

  it("paints thirty pictures in a second when the script takes most of its time", () => {
    expect(machine({ script: 0.014, dots: 0 })).toEqual({ density: 2, rate: 30 });
  });
});

/** Paper that refuses what a real one would, or would silently leave blank. */
function paper(canvas: HTMLCanvasElement) {
  const check = (name: string, values: unknown[]) => {
    for (const value of values) {
      if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`${name}(${values.join(", ")})`);
      if (typeof value === "string" && /NaN|undefined|Infinity/.test(value)) throw new Error(`${name}(${values.join(", ")})`);
    }
    const radii = { arc: [2], ellipse: [2, 3], createRadialGradient: [2, 5] }[name] ?? [];
    if (radii.some((at) => Number(values[at]) < 0)) throw new Error(`${name}: negative radius in ${values.join(", ")}`);
  };
  const gradient = {
    addColorStop(at: number, color: string) {
      check("addColorStop", [at, color]);
      if (at < 0 || at > 1) throw new Error(`addColorStop(${at})`);
    }
  };
  let strokes = 0;
  const state: Record<string, unknown> = { canvas, globalAlpha: 1, imageSmoothingEnabled: true };
  const sheet = new Proxy(state, {
    get(_, name: string) {
      if (name in state) return state[name];
      if (name === "strokes") return strokes;
      if (name === "measureText") return (text: string) => ({ width: text.length * 7 });
      if (name === "getTransform") return () => ({ a: 12 });
      return (...values: unknown[]) => {
        check(name, values);
        if (name === "fill" || name === "stroke" || name === "fillRect" || name === "drawImage") strokes++;
        if (name.startsWith("create")) return gradient;
      };
    },
    set(_, name: string, value) {
      check(name, [value]);
      state[name] = value;
      return true;
    }
  });
  return sheet as unknown as CanvasRenderingContext2D & { strokes: number };
}

describe("The painters of the seven worlds", () => {
  const sheets = new WeakMap<HTMLCanvasElement, ReturnType<typeof paper>>();
  let created: Array<ReturnType<typeof paper>> = [];
  beforeEach(() => {
    created = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      if (!sheets.has(this)) {
        sheets.set(this, paper(this));
        created.push(sheets.get(this)!);
      }
      return sheets.get(this) as never;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  /** Paints a few images of a land, as if some music went by, and all that is written on it. */
  function paint(piece: Piece, world: (typeof WORLDS)[number], gesture: Gesture | null, frame: { width: number; height: number }, now: number | null) {
    const canvas = document.createElement("canvas");
    const [landscape, signs] = [new Landscape(canvas), new Signs()];
    const score = scoreOf(piece);
    const passage = now === null ? 0 : passageAt(piece, now);
    landscape.resize(frame.width, frame.height, 1);
    let shot = aim(score, during(piece, passage), lookAt(piece, "loop", passage, now ?? 0), frame);
    for (let image = 0; image < 3; image++) {
      shot = glide(shot, aim(score, during(piece, passage), lookAt(piece, gesture, passage, now ?? 0), frame), [0, 0.5, 1][image], score.total);
      landscape.draw(piece, score, { world, shot, passage, heard: presenceIn(piece, gesture, passage), spin: 0.2, rolling: 1, place: 3 }, now, 7 + image * 1.7, 0.3);
      const grips = handlesIn(piece, score, gesture === "wheel" ? null : gesture, passage, null);
      const { grip } = grips[(image * 5) % grips.length];
      signs.draw({ easel: landscape.easel!, frame, piece, score, shot, gesture, passage, chosen: 0, cell: null, grip, held: image > 0, hand: image > 1 ? { x: 80, y: 90 } : null }, 1);
    }
    return { landscape, sheet: sheets.get(canvas)!, score, shot };
  }

  it.each(WORLDS)("%s takes every light and every gesture, flat, round, and in between", (world) => {
    for (const mode of MODES) expect(paint({ ...village, mode }, world, null, PAGES.computer, 21.4).sheet.strokes).toBeGreaterThan(200);
    for (const gesture of LOOKS) for (const now of [null, 60.2]) paint(ocean, world, gesture, now ? PAGES.phone : PAGES.lying, now);
    paint(startPiece("blank", ""), world, null, PAGES.computer, null);
  });

  it("turn a little planet in one piece, and paint again only what sounds", () => {
    for (const world of WORLDS) {
      const canvas = document.createElement("canvas");
      const landscape = new Landscape(canvas);
      const strokes = () => created.reduce((sum, sheet) => sum + sheet.strokes, 0);
      landscape.resize(PAGES.phone.width, PAGES.phone.height, 1);
      const turn = (piece: Piece, now: number) => {
        const before = strokes();
        const score = village === piece ? home : scoreOf(piece);
        const shot = aim(score, piece, lookAt(piece, "loop", 0, now), PAGES.phone);
        landscape.draw(piece, score, { world, shot, passage: 0, heard: presenceIn(piece, "loop", 0), spin: 0, rolling: 1, place: 0 }, now, 3, 1);
        return strokes() - before;
      };
      const home = scoreOf(village);
      const [first, second] = [turn(village, 20), turn(village, 20.5)];
      expect(second, world).toBeLessThan(first / 4);
      // A change is seen at once, and so is the other side of the hills.
      expect(turn(move(village, { kind: "hill", passage: 0, bar: 1 }, 2), 21), world).toBeGreaterThan(first / 2);
      expect(turn(village, 60), world).toBeGreaterThan(first / 2);
    }
  });

  it("know what a finger points at", () => {
    for (const world of WORLDS) {
      const { landscape, shot, score } = paint(village, world, null, PAGES.computer, 21.4);
      expect(landscape.under(shot.sun).kind, world).toBe("sun");
      expect(landscape.under(shot.wheel).kind, world).toBe("wheel");
      expect(landscape.under({ x: 300, y: PAGES.computer.height - 60 }).kind, world).toBe("water");
      expect(landscape.under({ x: 700, y: 4 }).kind, world).toBe("sky");
      const bird = score.melody.find(({ at }) => {
        const { x, y } = seen(shot.lens, at, lift(0));
        return x > 20 && x < 900 && Math.hypot(x - shot.sun.x, y - shot.sun.y) > 200;
      })!;
      expect(landscape.under(seen(shot.lens, bird.at, lift(bird.step))), world).toEqual({ kind: "bird", bird });
    }
  });
});
