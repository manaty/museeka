import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GESTURES, type Gesture } from "../../src/compose/advice";
import { passages, perform } from "../../src/compose/perform";
import { grooveIn, GROOVES } from "../../src/compose/inspire";
import { islandsOf } from "../../src/compose/journeys";
import { FIVE } from "../../src/compose/notation";
import { cellSize, COUNTER_ROLES, editSection, layBare, layersOf, readPiece, WORLDS, writeNotes, type Piece } from "../../src/compose/piece";
import { barOf } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { chordName, chordTones, mod, MODES, natural, stepName, type Chord } from "../../src/compose/theory";
import { trace, type ThemeNote } from "../../src/compose/theme";
import { during } from "../../src/compose/tide";
import { PARTS } from "../../src/compose/voices";
import { moveTo } from "../../src/compose/worlds";
import type { Point } from "../../src/studio/compose/drawing";
import { passageAt, presenceIn, programmeIn, sameMoment, sample } from "../../src/studio/compose/listening";
import { pullOf } from "../../src/studio/compose/telling";
import { words } from "../../src/studio/compose/words";
import { Axle, turnOf } from "../../src/studio/world/axle";
import { aim, courseIn, glide, seatOf, type Look } from "../../src/studio/world/camera";
import { HALF } from "../../src/studio/world/easel";
import { handlesIn } from "../../src/studio/world/handles";
import { calls, echoOf, move, nudge, rhythmsOf, sameMusic, shine, sourceOf, type Grip, type Hold, type Nudge } from "../../src/studio/world/hands";
import { Landscape, lift } from "../../src/studio/world/landscape";
import { closing, placeAt, reach, seen, type Lens } from "../../src/studio/world/lens";
import { Pace } from "../../src/studio/world/pace";
import { ladderOf, scoreOf } from "../../src/studio/world/score";
import { Signs } from "../../src/studio/world/signs";
import { ocean as sea } from "../../src/studio/world/skins/ocean";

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
            for (const number of [...Object.values(lens), wheel.x, wheel.y, wheel.radius]) expect(Number.isFinite(number), name).toBe(true);
            expect(lens.scale > 0 && lens.rise > 0, name).toBe(true);
            expect(sun.x > 0 && sun.x < frame.width && sun.y > 0 && sun.y < frame.height, `sun ${name}`).toBe(true);
            if (gesture === null) expect(wheel.x + wheel.radius < frame.width && wheel.y + wheel.radius < frame.height + 12, `wheel ${name}`).toBe(true);
          }
        }
      }
    }
  });

  it("gives each light and each speed its own seat, far enough from the next for a hand", () => {
    for (const [page, frame] of Object.entries({ ...PAGES, low: { width: 1000, height: 264 }, narrow: { width: 667, height: 290 } })) {
      for (const near of [false, true]) {
        const course = courseIn(frame, near);
        const seats = MODES.map((mode) => seatOf(course, mode, 80).y);
        const gaps = seats.slice(1).map((y, index) => y - seats[index]);
        expect(Math.min(...gaps), `${page} ${near}`).toBeGreaterThanOrEqual(14);
        expect(seats[0] > 60 && seats[5] < frame.height, `${page} ${near}`).toBe(true);
        expect(seatOf(course, "major", 140).x - seatOf(course, "major", 60).x, `${page} ${near}`).toBeGreaterThan(80);
      }
    }
  });

  it("follows the sun closer when a hand comes closer", () => {
    for (const frame of Object.values(PAGES)) {
      const seat = (gesture: Gesture | null) => aim(scoreOf(village), { mode: "minor", tempo: 60 }, lookAt(village, gesture, 0), frame).sun;
      expect(seat(null)).toEqual(seatOf(courseIn(frame, false), "minor", 60));
      expect(seat("light")).toEqual(seatOf(courseIn(frame, true), "minor", 60));
      expect(seat("light")).not.toEqual(seat(null));
    }
  });

  it("comes back whole from a window reduced to nothing", () => {
    const score = scoreOf(village);
    const at = (gesture: Gesture | null, frame: { width: number; height: number }) => aim(score, village, lookAt(village, gesture, 0), frame);
    for (const gesture of LOOKS) {
      for (const frame of [{ width: 1000, height: 140 }, { width: 390, height: 60 }, { width: 120, height: 20 }, { width: 40, height: 300 }]) {
        let shot = at(gesture, PAGES.computer);
        for (const page of [frame, frame, PAGES.computer]) {
          for (let image = 0; image < 60; image++) shot = glide(shot, at(gesture, page), 0.2, score.total);
          const { lens, wheel, sun } = shot;
          const name = `${gesture} ${frame.width}×${frame.height}`;
          expect([...Object.values(lens), wheel.radius, wheel.x, wheel.y, sun.x, sun.y].every(Number.isFinite), name).toBe(true);
          expect(lens.scale > 0 && lens.rise > 0 && wheel.radius > 0, name).toBe(true);
        }
        expect(shot.lens.rise).toBeCloseTo(at(gesture, PAGES.computer).lens.rise, 1);
      }
    }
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

describe("The wheel", () => {
  const [BAR, TOTAL] = [16, 512];
  const PICTURE = 0.13; // steps of the music between two pictures
  const range = (count: number) => Array.from({ length: count }, (_, index) => index);

  it("rolls once a bar with the music, forward, with what sounds at the top", () => {
    const axle = new Axle();
    for (const picture of range(280)) {
      const [now, before] = [picture * PICTURE, axle.turn];
      axle.follow(now + 6, now, BAR, 0.1);
      expect(axle.turn).toBeGreaterThanOrEqual(before);
      expect(axle.turn).toBeCloseTo(now / BAR, 6);
    }
  });

  it("goes with the land in silence, forward and back", () => {
    const axle = new Axle();
    for (const picture of range(101)) axle.follow(20 + (picture / 100) * BAR, null, BAR, 1);
    expect(axle.turn).toBeCloseTo(1, 6);
    for (const picture of range(151)) axle.follow(20 + BAR - (picture / 100) * BAR, null, BAR, 1);
    expect(axle.turn).toBeCloseTo(-0.5, 6);
  });

  it("goes with the hand that holds its rim, and does not jump when it is taken by its middle", () => {
    const middle = { x: 300, y: 200 };
    const turns = (way: Array<[x: number, y: number]>) => {
      const places = way.map(([x, y]) => ({ x: middle.x + x, y: middle.y + y }));
      return places.slice(1).reduce((sum, place, index) => sum + turnOf(middle, places[index], place), 0);
    };
    const around = (turn: number) => range(49).map((step): [number, number] => [34 * Math.sin((step / 24) * Math.PI * turn), -34 * Math.cos((step / 24) * Math.PI * turn)]);
    expect(turns(around(1))).toBeCloseTo(1, 6);
    expect(turns(around(-1))).toBeCloseTo(-1, 6);
    for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [-2, -3]]) {
      expect(Math.abs(turns(range(9).map((step) => [x + step * 5, y + step * 7.5]))), `from ${x}, ${y}`).toBeLessThan(1 / 12);
    }
  });

  /** Plays from a step while the land glides after the music. In no picture may the wheel jump, nor go against the land. */
  function play(axle: Axle, eye: number, from: number, pictures: number) {
    for (const picture of range(pictures)) {
      const [turn, step, now] = [axle.turn, eye, from + picture * PICTURE];
      eye += (now + 6 - eye) * 0.04;
      axle.follow(eye, now, BAR, 0.1);
      const [wheel, land] = [axle.turn - turn, (eye - step) / BAR];
      expect(Math.abs(wheel), `picture ${picture} from ${from}`).toBeLessThan(0.03);
      if (Math.abs(land) > 0.001) expect(wheel * land, `picture ${picture} from ${from}`).toBeGreaterThanOrEqual(0);
    }
    return { eye, now: from + (pictures - 1) * PICTURE };
  }
  /** How far what sounds is from the top, in turns. */
  const awry = (axle: Axle, now: number) => mod(axle.turn - now / BAR + 0.5, 1) - 0.5;

  it("goes the way of the land when the music jumps, until what sounds is at the top", () => {
    for (const there of [300, 85, 79, 76, 72, 40, 3]) {
      const axle = new Axle();
      const { eye } = play(axle, 70, 64, 80);
      const { now } = play(axle, eye, there, 200);
      expect(awry(axle, now), `${there}`).toBeCloseTo(0, 2);
    }
  });

  it("goes back with the land to the beginning of the bar, where the music starts again", () => {
    for (const stop of [66, 69, 72, 75, 79]) {
      const axle = new Axle();
      let { eye } = play(axle, 6, 0, Math.round(stop / PICTURE));
      for (const _ of range(60)) axle.follow((eye += (stop + 6 - eye) * 0.04), null, BAR, 0.1); // the land stops gently, and the wheel with it
      const { now } = play(axle, eye, 64, 160);
      expect(awry(axle, now), `${stop}`).toBeCloseTo(0, 2);
    }
  });

  it("comes back to the music once a hand lets it go, and stays where it is left in silence", () => {
    for (const pull of [0.25, -0.25]) {
      const axle = new Axle();
      const { eye, now } = play(axle, 6, 0, 40);
      for (const picture of range(20)) {
        axle.turn += pull / 20;
        axle.follow(eye, now + picture * PICTURE, BAR, 0);
      }
      expect(awry(axle, now + 19 * PICTURE)).toBeCloseTo(pull, 6);
      const { now: later } = play(axle, eye, now + 20 * PICTURE, 160);
      expect(awry(axle, later)).toBeCloseTo(0, 2);
      axle.follow(eye, null, BAR, 1);
      const rest = axle.turn;
      axle.turn += pull;
      axle.follow(eye, null, BAR, 1);
      expect(axle.turn).toBeCloseTo(rest + pull, 6);
    }
  });

  it("never runs so fast that its spokes seem to go backwards", () => {
    const axle = new Axle();
    axle.follow(20, null, BAR, 1);
    axle.follow(20 + 8 * BAR, null, BAR, 1);
    expect(axle.turn).toBeCloseTo(1 / 12 / 3, 6); // a third of the way to the next blade
  });

  it("does not stumble when the piece comes back to its beginning", () => {
    const axle = new Axle();
    axle.follow(TOTAL - 1, TOTAL - PICTURE * 4, BAR, 1);
    for (const _ of range(60)) axle.follow(TOTAL - 1, TOTAL - PICTURE * 4, BAR, 1);
    for (const picture of range(12)) {
      const before = axle.turn;
      axle.follow(TOTAL - 1 + picture * PICTURE, mod(TOTAL + (picture - 3) * PICTURE, TOTAL), BAR, 0.1);
      expect(axle.turn - before).toBeGreaterThanOrEqual(0);
      expect(axle.turn - before).toBeLessThan(0.012);
    }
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

  const HOME = { degree: 0 };

  it("puts home at the foot of the ladder, and each chord on its own rung", () => {
    for (const mode of MODES) {
      const { rungs, at, height } = ladderOf(mode, HOME);
      expect([rungs[0].degree, at, height], mode).toEqual([0, 0, 0]);
      expect(rungs).toHaveLength(islandsOf(mode).length);
      rungs.forEach((chord, rung) => expect(ladderOf(mode, { ...chord, color: "seventh" }), mode).toEqual({ rungs, at: rung, height: rung / (rungs.length - 1) }));
    }
    expect(scoreOf(village).hills.filter(({ chord }) => chord.degree === 0).every(({ tension }) => tension === 0)).toBe(true);
  });

  it("finds a place among the others for a chord its light does not know", () => {
    const stranger: Chord = { degree: 2, borrowed: { root: 3, major: true } };
    const { rungs } = ladderOf("major", HOME);
    const odd = ladderOf("major", stranger);
    expect(odd.rungs[odd.at]).toEqual(stranger);
    expect(odd.rungs.filter((_, rung) => rung !== odd.at)).toEqual(rungs);
    expect([ladderOf("major", odd.rungs[odd.at - 1]).height < odd.height, odd.height < ladderOf("major", odd.rungs[odd.at + 1]).height]).toEqual([true, true]);
    // The chord that leads home from a minor light belongs to the major one.
    expect(ladderOf("major", FIVE)).toEqual(ladderOf("major", { degree: 4 }));
  });

  it("colours each hill with the root of its chord, under the light of its passage", () => {
    for (const piece of pieces) {
      for (const { root, passage, bar, section } of scoreOf(piece).hills) {
        const [bass] = chordTones(piece.tide[passage].mode ?? piece.mode, piece.sections[section].chords[bar]);
        expect(root, `${piece.name} ${passage} ${bar}`).toBe(mod(piece.tonic + bass, 12));
      }
    }
  });

  it("flies the second line where it is heard: above the melody when it sounds above, below when it sounds below", () => {
    const mean = (list: number[]) => list.reduce((sum, each) => sum + each, 0) / list.length;
    const everyone = (piece: Piece): Piece => ({ ...piece, parts: piece.parts.map((part) => ({ ...part, on: true })), tide: piece.tide.map((passage) => ({ ...passage, level: PARTS.length })) });
    for (const start of pieces) {
      for (const world of WORLDS) {
        for (const counter of COUNTER_ROLES) {
          const piece = { ...everyone(moveTo(start, world)), counter };
          const pitches = (id: string) => perform(piece).sounds.filter(({ part }) => part === id).map(({ midi }) => midi);
          // Whoever answers waits for a silence, and some melodies have none.
          if (counter === "answer" && !pitches("counter").length) continue;
          const score = scoreOf(piece);
          const above = ((mean(pitches("counter")) - mean(pitches("melody"))) * 7) / 12;
          const heard = mean(score.melody.map(({ step }) => step)) + above;
          const steps = score.counter.map(({ step }) => step);
          const name = `${piece.name} ${world} ${counter}: heard at ${heard}, drawn at ${mean(steps)}`;
          expect(steps.every((step) => step >= -7.01 && step <= 14.01), name).toBe(true);
          // Too far to be seen where it is heard, it comes as near as the picture lets it.
          const edge = Math.min(...steps) < -6.99 || Math.max(...steps) > 13.99;
          if (edge) expect(Math.sign(mean(steps) - heard + above), name).toBe(Math.sign(above));
          else expect(Math.abs(mean(steps) - heard), name).toBeLessThan(0.6);
        }
      }
    }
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
    const { rungs, at } = ladderOf(village.mode, chordsOf(village, 0)[1]);
    for (let by = -20; by <= 20; by++) {
      const moved = move(village, hold, by);
      expect(ladderOf(village.mode, chordsOf(moved, 0)[1]).at).toBe(Math.max(0, Math.min(rungs.length - 1, at + by)));
      expect(chordsOf(moved, 0).filter((_, bar) => bar !== 1)).toEqual(chordsOf(village, 0).filter((_, bar) => bar !== 1));
    }
    expect(move(village, hold, 0)).toBe(village);
  });

  /** All the holds of a passage, as the keyboard finds them. */
  const holdsIn = (piece: Piece, gesture: Gesture | null, passage: number): Hold[] =>
    handlesIn(piece, scoreOf(piece), gesture, passage, null).flatMap(({ grip }) => (grip.kind === "sun" ? [] : [grip]));
  const step = (way: Nudge, ...notches: number[]) => notches.reduce(nudge, way);

  it("gives back with an arrow what the other has just changed, in every passage and under every light", () => {
    for (const piece of pieces) {
      piece.tide.forEach((_, passage) => {
        for (const gesture of [null, "theme", "stars"] as const) {
          for (const hold of holdsIn(piece, gesture, passage)) {
            const still: Nudge = { hold, from: piece, by: 0, piece };
            const name = `${piece.name} ${passage} ${JSON.stringify(hold)}`;
            for (const [there, back] of [[1, -1], [-1, 1]]) {
              const once = step(still, there);
              if (once === still) continue; // the end of its course
              expect(sameMusic(step(once, back).piece, piece), name).toBe(true);
              const twice = step(once, there);
              if (twice !== once) expect(sameMusic(step(twice, back, back).piece, piece), name).toBe(true);
            }
          }
        }
      });
    }
  });

  it("leaves a chord from elsewhere as it is, for the passages that hear it so", () => {
    // In its last passage, under a major light, this chord is at home. In the others it comes from another key.
    const memory = startPiece("memory", "");
    const hold = { kind: "hill", passage: 3, bar: 3 } as const;
    expect(memory.tide[3].mode).toBe("major");
    expect(memory.sections[0].chords[3]).toEqual(FIVE);
    expect(natural("major", FIVE)).toEqual({ degree: 4 });
    expect(move(memory, hold, 0)).toBe(memory);
    const names = (piece: Piece) => scoreOf(piece).hills.map(({ chord, passage }) => chordName(during(piece, passage), chord, "en"));
    expect(names(memory).slice(0, 4)).toEqual(["Am9", "Fmaj7", "Dm", "E"]);
    const still: Nudge = { hold, from: memory, by: 0, piece: memory };
    expect(names(step(still, -1).piece)).not.toEqual(names(memory));
    expect(names(step(still, -1, 1).piece)).toEqual(names(memory));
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
    const lowest = (each: Piece) => scoreOf(each).melody.find(({ cell, note }) => cell === 1 && note === 2)!;
    expect(flight(move(piece, { kind: "bird", bird: lowest(piece) }, -2))).toEqual([4, 2, -2, 3]);
    expect(flight(move(piece, { kind: "bird", bird: lowest(piece) }, 1))).toEqual([4, 2, 1, 3]);
    // Even where the group has no room left to make up for it.
    for (const shift of [-7, 7]) {
      const far = editSection(piece, 0, ({ path }) => ({ path: path.map((cell) => (cell.mirror ? { ...cell, shift } : cell)) }));
      const others = (each: Piece) => flight(each).filter((_, note) => note !== 2);
      for (const by of [-3, -1, 1, 3]) expect(others(move(far, { kind: "bird", bird: lowest(far) }, by)), `${shift} ${by}`).toEqual(others(far));
    }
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

  it("finds the rhythm of a person again, one arrow back or all the way round", () => {
    const wheelOf = (piece: Piece) => handlesIn(piece, scoreOf(piece), null, 0, null).find(({ id }) => id === "land-wheel")!;
    const still: Nudge = { hold: { kind: "wheel", passage: 0 }, from: village, by: 0, piece: village };
    expect(wheelOf(village)).toMatchObject({ value: 0, low: 0, high: GROOVES.length });
    const turns = GROOVES.map((_, index) => step(still, ...Array<number>(index + 1).fill(1)).piece);
    expect(turns.map((piece) => wheelOf(piece).value)).toEqual([1, 2, 3, 4, 5]);
    expect(turns.map(({ wheel }) => wheel)).toEqual(GROOVES.map((id) => grooveIn(village.meter, id)));
    expect(sameMusic(step(still, 1, -1).piece, village)).toBe(true);
    expect(sameMusic(step(still, ...Array<number>(GROOVES.length + 1).fill(1)).piece, village)).toBe(true);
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

  it("changes no chord with the light: what a passage of its own plays stays, and the sun can come back", () => {
    for (const piece of pieces) {
      piece.tide.forEach((block, passage) => {
        for (const mode of MODES) {
          const shone = shine(piece, passage, mode, piece.tempo);
          expect(shone.sections, `${piece.name} ${passage} ${mode}`).toEqual(piece.sections);
          expect(sameMusic(shine(shone, passage, block.mode ?? piece.mode, piece.tempo), piece), `${piece.name} ${passage} ${mode}`).toBe(true);
          piece.tide.forEach((other, index) => {
            if (index !== passage && other.mode) expect(during(shone, index).mode).toBe(other.mode);
          });
        }
      });
    }
  });

  it("shows where the chord before wants to go: home, from the edge of the world", () => {
    const piece = editSection({ ...village, mode: "major" }, 0, ({ chords }) => ({ chords: chords.map((_, bar) => ({ degree: bar === 0 ? 4 : 0 })) }));
    const called = islandsOf("major").filter(({ chord }) => calls(piece, 0, 1, chord));
    expect(calls(piece, 0, 1, { degree: 0 })).toBe(true);
    expect(called.length).toBeLessThan(islandsOf("major").length);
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

  it("tell the pull of each chord as the sea chart does", () => {
    for (const piece of pieces) {
      piece.tide.forEach((_, passage) => {
        const lit = during(piece, passage);
        const chart = new Map(islandsOf(lit.mode).map(({ chord, far, tension }) => [chordName(lit, chord, "fr"), far ? words.journey.far : pullOf(tension)]));
        const hills = handlesIn(piece, scoreOf(piece), null, passage, null).filter(({ grip }) => grip.kind === "hill");
        const { chords } = piece.sections[piece.tide[passage].section];
        expect(hills).toHaveLength(chords.length);
        hills.forEach(({ text }, bar) => {
          const { color: _, ...plain } = chords[bar];
          const told = [...chart.values(), words.journey.far].filter((pull) => text.endsWith(pull));
          expect(told, `${piece.name} ${passage} ${bar} ${text}`).toContain(chart.get(chordName(lit, plain, "fr")) ?? words.journey.far);
        });
      });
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
  const written: Array<{ text: string; x: number; y: number }> = [];
  /** The middle of each circle, on the page, whichever way the sheet is turned when it is drawn. */
  const circles: Point[] = [];
  const state: Record<string, unknown> = { canvas, written, circles, globalAlpha: 1, imageSmoothingEnabled: true };
  let turned = [1, 0, 0, 1, 0, 0];
  const kept: Array<typeof turned> = [];
  const turns: Record<string, (...values: number[]) => typeof turned> = {
    translate: (x, y) => [1, 0, 0, 1, x, y],
    scale: (x, y) => [x, 0, 0, y, 0, 0],
    rotate: (angle) => [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]
  };
  const onPage = (x: number, y: number, [a, b, c, d, e, f] = turned) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
  const sheet = new Proxy(state, {
    get(_, name: string) {
      if (name in state) return state[name];
      if (name === "strokes") return strokes;
      if (name === "measureText") return (text: string) => ({ width: text.length * 7 });
      if (name === "getTransform") return () => ({ a: 12 });
      return (...values: unknown[]) => {
        check(name, values);
        if (name === "fill" || name === "stroke" || name === "fillRect" || name === "drawImage") strokes++;
        if (name === "fillText") written.push({ text: values[0] as string, x: values[1] as number, y: values[2] as number });
        if (name === "arc") circles.push(onPage(values[0] as number, values[1] as number));
        if (name === "save") kept.push(turned);
        if (name === "restore") turned = kept.pop() ?? turned;
        if (name === "setTransform") turned = values as number[];
        if (name in turns) {
          const [a, b, c, d, e, f] = turns[name](...(values as number[]));
          const [along, down, middle] = [onPage(a, b, [...turned.slice(0, 4), 0, 0]), onPage(c, d, [...turned.slice(0, 4), 0, 0]), onPage(e, f)];
          turned = [along.x, along.y, down.x, down.y, middle.x, middle.y];
        }
        if (name.startsWith("create")) return gradient;
      };
    },
    set(_, name: string, value) {
      check(name, [value]);
      state[name] = value;
      return true;
    }
  });
  return sheet as unknown as CanvasRenderingContext2D & { strokes: number; written: typeof written; circles: Point[] };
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
      sheets.get(canvas)!.written.length = 0; // what is written on the last image stays
      shot = glide(shot, aim(score, during(piece, passage), lookAt(piece, gesture, passage, now ?? 0), frame), [0, 0.5, 1][image], score.total);
      landscape.draw(piece, score, { world, shot, passage, heard: presenceIn(piece, gesture, passage), turn: 0.2, rolling: 1, place: 3 }, now, 7 + image * 1.7, 0.3);
      const grips = handlesIn(piece, score, gesture === "wheel" ? null : gesture, passage, null);
      const { grip } = grips[(image * 5) % grips.length];
      signs.draw({ easel: landscape.easel!, frame, piece, score, shot, gesture, passage, chosen: 0, cell: null, grip, held: image > 0, hand: image > 1 ? { x: 80, y: 90 } : null, near: shot.lens.step }, 1);
    }
    return { landscape, sheet: sheets.get(canvas)!, score, shot };
  }

  it.each(WORLDS)("%s takes every light and every gesture, flat, round, and in between", (world) => {
    for (const mode of MODES) expect(paint({ ...village, mode }, world, null, PAGES.computer, 21.4).sheet.strokes).toBeGreaterThan(200);
    for (const gesture of LOOKS) for (const now of [null, 60.2]) paint(ocean, world, gesture, now ? PAGES.phone : PAGES.lying, now);
    paint(startPiece("blank", ""), world, null, PAGES.computer, null);
    for (const gesture of [null, "light", "tide", "loop"] as const) paint(ocean, world, gesture, { width: 1000, height: 120 }, 60.2);
  });

  it("roll their wheel the way one goes over the land, and with the ground at the heart of a little planet", () => {
    // A single pebble, that sounds at the third step of each bar.
    const alone = Object.fromEntries(Object.entries(village.wheel).map(([ring, lanes]) => [ring, lanes.map((_, step) => (ring === "low" && step === 2 ? 0 : null))]));
    const piece = { ...village, wheel: alone as Piece["wheel"] };
    const score = scoreOf(piece);
    /** Where the pebble is around its axle, and where a hill of the land stands. */
    const look = (gesture: Gesture | null, now: number) => {
      const canvas = document.createElement("canvas");
      const landscape = new Landscape(canvas);
      landscape.resize(PAGES.computer.width, PAGES.computer.height, 1);
      const shot = aim(score, piece, lookAt(piece, gesture, 0, now), PAGES.computer);
      const axle = new Axle();
      for (let picture = 0; picture < 99; picture++) axle.follow(shot.lens.step, now, score.bar, 1);
      landscape.draw(piece, score, { world: "ocean", shot, passage: 0, heard: presenceIn(piece, gesture, 0), turn: axle.turn, rolling: 1, place: 0 }, now, 3, 1);
      const around = sheets.get(canvas)!.circles.map(({ x, y }) => ({ x: x - shot.wheel.x, y: y - shot.wheel.y }));
      const pebble = around.filter(({ x, y }) => Math.hypot(x, y) > 1).at(-1)!; // its rings are drawn around the axle
      return { ...pebble, hill: seen(shot.lens, 8, 0.5).x };
    };
    for (const gesture of [null, "loop"] as const) {
      const [sounds, later] = [look(gesture, 2), look(gesture, 3)];
      expect(sounds.x, `${gesture}`).toBeCloseTo(0, 6);
      expect(sounds.y, `${gesture}`).toBeLessThan(-10);
      expect(later.hill, `${gesture}`).toBeLessThan(sounds.hill); // the land goes by to the left
      if (gesture === "loop") expect(later.x).toBeLessThan(-5);
      else expect(later.x).toBeGreaterThan(5);
    }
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
        landscape.draw(piece, score, { world, shot, passage: 0, heard: presenceIn(piece, "loop", 0), turn: 0, rolling: 1, place: 0 }, now, 3, 1);
        return strokes() - before;
      };
      const home = scoreOf(village);
      const [first, second] = [turn(village, 20), turn(village, 20.5)];
      expect(second, world).toBeLessThan(first / 4);
      // A change is seen at once, and so is the other side of the hills.
      expect(turn(move(village, { kind: "hill", passage: 0, bar: 1 }, -2), 21), world).toBeGreaterThan(first / 2);
      expect(turn(village, 60), world).toBeGreaterThan(first / 2);
    }
  });

  it("show every hill and every note in sight, once, and leave the others", () => {
    for (const [gesture, frame] of [[null, PAGES.computer], ["journey", PAGES.phone], ["tide", PAGES.lying], ["loop", PAGES.phone]] as const) {
      const [hill, bloom] = [vi.spyOn(sea, "hill"), vi.spyOn(sea, "bloom")];
      const { score, shot } = paint(ocean, "ocean", gesture, frame, null);
      // On the last image. A planet has been painted once, on the first.
      const last = <T extends { step: number }>(calls: Array<[{ lens: Lens }, T]>) =>
        calls.filter(([{ lens }]) => gesture === "loop" || lens === shot.lens).map(([, { step }]) => step);
      const [hills, notes] = [last(hill.mock.calls), last(bloom.mock.calls)];
      for (const spy of [hill, bloom]) spy.mockRestore();
      expect(new Set(notes).size, `${gesture}`).toBe(notes.length);
      expect(new Set(hills).size, `${gesture}`).toBe(hills.length);
      if (gesture === "loop") {
        expect(new Set(hills.map((step) => mod(step, score.total))).size).toBe(score.hills.length);
        expect(notes).toHaveLength(score.bars.flatMap(({ cascade = [] }) => cascade).length);
        continue;
      }
      const [from, to] = [0, frame.width].map((x) => placeAt(shot.lens, { x, y: 0 }).step / score.bar);
      const seen = Array.from({ length: 80 }, (_, index) => index - 20 + 0.5).filter((middle) => middle + HALF > from && middle - HALF < to);
      expect(hills.map((step) => step / score.bar)).toEqual(expect.arrayContaining(seen));
      expect(hills.length, `${gesture}`).toBeLessThanOrEqual(seen.length + 2);
      for (const step of notes) expect(step / score.bar > from - 1 && step / score.bar < to + 0.5, `${gesture} ${step}`).toBe(true);
    }
  });

  it("write the names of the notes clear of one another, and always that of home", () => {
    for (const piece of pieces) {
      const { tonic, mode } = during(piece, 0);
      const home = stepName({ tonic, mode }, 0, "en");
      for (const frame of [...Object.values(PAGES), { width: 320, height: 250 }, { width: 390, height: 380 }]) {
        const names = paint(piece, "ocean", "theme", frame, null).sheet.written.filter(({ x }, _, all) => x === Math.min(...all.map((each) => each.x)));
        const heights = names.map(({ y }) => y).sort((a, b) => a - b);
        const gaps = heights.slice(1).map((y, index) => y - heights[index]);
        expect(names.map(({ text }) => text), `${piece.name} ${frame.width}`).toContain(home);
        expect(Math.min(...gaps), `${piece.name} ${frame.width}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it("write beside the hand, even where a short loop shows the same hill twice", () => {
    const blank = startPiece("blank", "");
    const frame = { width: 1900, height: 1000 };
    const score = scoreOf(blank);
    for (const at of [0, 0.3, 0.6, 0.9]) {
      const canvas = document.createElement("canvas");
      const landscape = new Landscape(canvas);
      landscape.resize(frame.width, frame.height, 1);
      const shot = aim(score, blank, lookAt(blank, null, 0, at * score.total), frame);
      landscape.draw(blank, score, { world: "ocean", shot, passage: 0, heard: presenceIn(blank, null, 0), turn: 0, rolling: 1, place: 0 }, null, 3, 1);
      const [from, to] = [0, frame.width].map((x) => placeAt(shot.lens, { x, y: 0 }).step);
      expect(to - from).toBeGreaterThan(score.total);
      const { written } = sheets.get(canvas)!;
      for (let x = 60; x < frame.width; x += 120) {
        const near = placeAt(shot.lens, { x, y: 0 }).step;
        const bar = Math.floor(near / score.bar);
        for (const grip of [{ kind: "hill", passage: 0, bar: mod(bar, score.hills.length) }, { kind: "water", passage: 0 }] as const) {
          written.length = 0;
          new Signs().draw({ easel: landscape.easel!, frame, piece: blank, score, shot, gesture: null, passage: 0, chosen: 0, cell: null, grip, held: true, hand: { x, y: 500 }, near }, 1);
          const summit = seen(shot.lens, (bar + 0.5) * score.bar, 0).x;
          if (grip.kind === "water" || (summit > 0 && summit < frame.width)) expect(written.length, `${grip.kind} at ${x}`).toBeGreaterThan(3);
          for (const each of written) expect(Math.abs(each.x - x), `${grip.kind} ${each.text} at ${x}`).toBeLessThan(shot.lens.scale * score.bar);
        }
      }
    }
  });

  it("leave the pole of the chosen passage in the middle while a mouse goes to the sun", () => {
    const blank = { ...startPiece("blank", ""), tempo: 160 }; // the sun is far in the east
    const frame = { width: 1900, height: 1000 };
    const score = scoreOf(blank);
    const canvas = document.createElement("canvas");
    const landscape = new Landscape(canvas);
    landscape.resize(frame.width, frame.height, 1);
    const shot = aim(score, blank, lookAt(blank, "tide", 0), frame);
    landscape.draw(blank, score, { world: "ocean", shot, passage: 0, heard: presenceIn(blank, "tide", 0), turn: 0, rolling: 1, place: 0 }, null, 3, 1);
    const { written } = sheets.get(canvas)!;
    const poleWith = (grip: Grip | null, near: number) => {
      written.length = 0;
      new Signs().draw({ easel: landscape.easel!, frame, piece: blank, score, shot, gesture: "tide", passage: 0, chosen: 0, cell: null, grip, held: false, hand: null, near }, 1);
      return written.map(({ x }) => x);
    };
    const [middle, east] = [shot.lens.step, placeAt(shot.lens, shot.sun).step];
    expect(east - middle).toBeGreaterThan(score.total);
    expect(poleWith({ kind: "sun", passage: 0 }, east)).toEqual(poleWith(null, middle));
    expect(poleWith({ kind: "water", passage: 0 }, east)).not.toEqual(poleWith(null, middle));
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
