import { beforeEach, describe, expect, it, vi } from "vitest";
import { GESTURES, remarksOn, type Gesture } from "../../src/compose/advice";
import { canSurprise, scatter, surprise } from "../../src/compose/inspire";
import { currentTo, islandsOf, tensionOf } from "../../src/compose/journeys";
import { lessonOf } from "../../src/compose/lessons";
import { DRUMS, perform, rehearse } from "../../src/compose/perform";
import { DRUM_RINGS, editSection, fit, layersOf, readPiece, RINGS, type Piece } from "../../src/compose/piece";
import { barOf, METERS } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { chordTones, MODES, type Chord } from "../../src/compose/theory";
import { LONGEST, movePart, removePassage, repeatPassage, setPassage, togglePart } from "../../src/compose/tide";
import { PARTS, type PartId } from "../../src/compose/voices";
import { createSeededRandom } from "../../src/generation/random";
import { currentsFrom, spotsIn, wayBetween } from "../../src/studio/compose/chart";
import { isWhole, partOf, passageAt, programmeFor, sameMoment, sample, without, type Instrument } from "../../src/studio/compose/listening";
import { findPiece, forgetPiece, keepPiece, listPieces, welcome } from "../../src/studio/compose/pieces";
import { rosetteOf } from "../../src/studio/compose/rosette";

const village = startPiece("village", "Test");
/** The scenes that are music already. */
const pieces = SCENES.filter((id) => id !== "blank").map((id) => startPiece(id, id));
const levels = ({ tide }: Piece) => tide.map(({ level }) => level);
const playing = (piece: Piece) => layersOf(piece).map(({ id }) => id);

describe("Advice", () => {
  const missing = (piece: Piece) => GESTURES.flatMap((gesture) => remarksOn(gesture, piece, 0).filter(({ ok }) => !ok).map(({ id }) => id));

  it("finds little to say about the scenes, and a lot about an empty page", () => {
    for (const piece of pieces) expect(missing(piece).length, `${piece.name}: ${missing(piece)}`).toBeLessThanOrEqual(3);
    expect(missing(startPiece("blank", "")).length).toBeGreaterThan(6);
  });

  it("sees a journey leave home, and come back", () => {
    const said = (degrees: number[]) => remarksOn("journey", editSection(village, 0, () => ({ chords: degrees.map((degree) => ({ degree })) })), 0).filter(({ ok }) => ok).map(({ id }) => id);
    expect(said([0, 3, 4, 4])).toEqual(["home", "away", "back"]);
    expect(said([0, 5, 0, 5])).toEqual(["home"]);
    expect(said([3, 4, 3, 4])).not.toContain("home");
  });

  it("hears a summit, a breath, and a line too wide to sing", () => {
    const said = (theme: Array<[at: number, length: number, step: number]>) => {
      const piece = editSection({ ...village, magnet: false }, 0, () => ({ span: 1, path: [{ shift: 0 }], theme: theme.map(([at, length, step]) => ({ at, length, step })) }));
      return Object.fromEntries(remarksOn("theme", piece, 0).map(({ id, ok }) => [id, ok]));
    };
    expect(said([[0, 4, 0], [4, 4, 4], [8, 8, 2]])).toEqual({ summit: true, reach: true, breath: true });
    expect(said([[0, 4, 4], [4, 4, 0], [8, 4, 4], [12, 4, -5]])).toEqual({ summit: false, reach: false, breath: false });
    expect(said([[0, 4, 4], [4, 4, 0], [8, 4, 2], [12, 4, 4]])).toMatchObject({ summit: true }); // a valley has one bottom
  });

  it("never stumbles on a piece that says nothing", () => {
    const silent = fit({ ...village, parts: village.parts.map((part) => ({ ...part, on: false })), sections: [{ ...village.sections[0], theme: [] }], tide: [{ section: 0, level: 1 }] });
    for (const gesture of GESTURES) expect(remarksOn(gesture, silent, 0).every(({ ok }) => typeof ok === "boolean"), gesture).toBe(true);
    expect(perform(silent).sounds).toEqual([]);
    expect(rosetteOf(silent).notes).toEqual([]);
  });
});

describe("Another light", () => {
  it("keeps the steps and the chords, and only recolours them", () => {
    for (const mode of MODES) {
      const lit = { ...village, mode };
      expect(readPiece(lit)).toEqual(lit);
      expect(lit.sections.map(({ theme }) => theme)).toEqual(village.sections.map(({ theme }) => theme));
      expect(lit.sections.map(({ chords }) => chords.map(({ degree }) => degree))).toEqual(village.sections.map(({ chords }) => chords.map(({ degree }) => degree)));
    }
  });

  it("welcomes a stranger when its scale holds it already", () => {
    const stranger = { degree: 4, borrowed: { root: 7, major: true } };
    const native = { degree: 4 };
    expect(chordTones("major", stranger)).toEqual(chordTones("major", native));
    expect(tensionOf("major", stranger)).toBe(tensionOf("major", native));
    for (const other of [{ degree: 0 }, { degree: 3, borrowed: { root: 5, major: false } }]) {
      expect(currentTo("major", stranger, other)).toBe(currentTo("major", native, other));
      expect(currentTo("major", other, stranger)).toBe(currentTo("major", other, native));
    }
    expect(currentTo("major", native, stranger)).toBe(0);
    // The ear wants the same of both.
    const said = (chords: Chord[]) => remarksOn("journey", editSection({ ...village, mode: "major" }, 0, () => ({ chords })), 0);
    for (const at of [0, 1, 3]) {
      const written = (chord: Chord) => said([0, 1, 2, 3].map((bar) => (bar === at ? chord : { degree: 0 })));
      expect(written(stranger)).toEqual(written(native));
    }
  });
});

describe("Surprise me", () => {
  it("only touches the gesture it is asked for", () => {
    const touched: Partial<Record<Gesture, Array<keyof Piece>>> = {
      light: ["mode", "tonic", "tempo", "sections"], journey: ["sections"], theme: ["sections"], stars: ["sections"], wheel: ["wheel"], tide: ["tide"]
    };
    for (const gesture of GESTURES) {
      for (let seed = 0; seed < 5; seed++) {
        const next = surprise(gesture, village, 0, createSeededRandom(seed));
        const changed = (Object.keys(village) as Array<keyof Piece>).filter((key) => JSON.stringify(next[key]) !== JSON.stringify(village[key]));
        expect(changed.every((key) => touched[gesture]?.includes(key)), `${gesture}: ${changed}`).toBe(true);
        expect(changed.length > 0).toBe(canSurprise(gesture));
      }
    }
  });

  it("lays any number of pebbles on any ring, as evenly as it can", () => {
    for (const meter of METERS) {
      for (const ring of RINGS) {
        for (let count = 0; count <= barOf(meter); count++) {
          const lanes = scatter(ring, count, meter);
          expect(lanes.filter((lane) => lane !== null)).toHaveLength(count);
          expect(readPiece(fit({ ...village, meter, wheel: { ...village.wheel, [ring]: lanes } })), `${ring} ${count}`).not.toBeNull();
          const hits = lanes.flatMap((lane, step) => (lane === null ? [] : [step]));
          const gaps = hits.map((step, index) => (hits[index + 1] ?? hits[0] + barOf(meter)) - step);
          if (count) expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});

describe("The tide", () => {
  it("repeats, removes and changes passages, between one and as many as can be drawn", () => {
    const twice = repeatPassage(village, 1);
    expect(twice.tide[2]).toEqual(village.tide[1]);
    expect(removePassage(twice, 2)).toEqual(village);
    let long = village;
    for (let index = 0; index < 20; index++) long = repeatPassage(long, 0);
    expect(long.tide).toHaveLength(LONGEST);
    let short = village;
    for (let index = 0; index < 20; index++) short = removePassage(short, 0);
    expect(short.tide).toEqual([village.tide.at(-1)]);
    expect(setPassage(village, 0, { level: 99 }).tide[0].level).toBe(layersOf(village).length);
  });

  it("goes on covering the same parts when one leaves or joins", () => {
    const covered = (piece: Piece) => piece.tide.map(({ level }) => playing(piece).slice(0, level));
    for (const id of PARTS) {
      const without = togglePart(village, id);
      expect(playing(without)).toEqual(playing(village).filter((each) => each !== id));
      for (const [index, before] of covered(village).entries()) {
        const left = before.filter((each) => each !== id);
        // The sea never goes dry: when the only part heard leaves, the next one takes its place.
        expect(covered(without)[index], `${id} ${index}`).toEqual(left.length ? left : playing(without).slice(0, 1));
      }
      const back = togglePart(without, id);
      expect(playing(back)).toEqual(playing(village));
      const loudest = Math.max(...levels(village));
      if (loudest === layersOf(village).length) expect(Math.max(...levels(back))).toBe(loudest);
    }
  });

  it("moves a part past the next one that plays, and stops at both ends", () => {
    const [first, second] = playing(village);
    expect(playing(movePart(village, first, 1)).slice(0, 2)).toEqual([second, first]);
    expect(movePart(village, first, -1)).toBe(village);
    expect(movePart(village, playing(village).at(-1)!, 1)).toBe(village);
    const quiet = togglePart(village, second);
    expect(playing(movePart(quiet, first, 1))[1]).toBe(first);
  });
});

describe("What is heard during a gesture", () => {
  it("brings forward what the gesture shapes, even a part the piece leaves out", () => {
    const mute = { ...village, parts: village.parts.map((part) => ({ ...part, on: part.id !== "melody" })) };
    const { performance, focus } = programmeFor(mute, "theme", 0);
    expect(performance.sounds.some(({ part }) => part === "melody")).toBe(true);
    expect(focus!.melody).toBeGreaterThan(focus!.drums!);
    expect(programmeFor(mute, "tide", 0).performance).toEqual(perform(mute));
  });

  it("lets the game choose the layers in the loop", () => {
    const { performance, focus } = programmeFor(village, "loop", 0, 2);
    expect(Object.entries(focus!).filter(([, level]) => level).map(([id]) => id).sort()).toEqual(playing(village).slice(0, 2).sort());
    expect(new Set(performance.sounds.map(({ part }) => part))).toEqual(new Set(playing(village)));
  });

  it("lets each instrument of the wheel rest while the others go on", () => {
    const { versions } = lessonOf("wheel");
    const players: Instrument[] = [...RINGS, "melody"];
    for (const piece of [...versions, fit({ ...versions[1], wheel: { ...versions[1].wheel, chords: versions[1].wheel.chords.map(() => null) } })]) {
      const programme = programmeFor(piece, "wheel", 0);
      /** Who is heard, and what they play. */
      const heard = (resting: Instrument[]) => {
        const { performance, focus } = without(programme, resting);
        const playing = performance.sounds.filter(({ part }) => focus![part]! > 0);
        const notes = (player: Instrument) => playing.filter(({ part, midi }) => part === partOf(player) && (part !== "drums" || DRUM_RINGS.some((ring) => ring === player && DRUMS[ring] === midi)));
        return Object.fromEntries(players.map((player) => [player, notes(player)]));
      };
      const everyone = heard([]);
      expect(Object.values(everyone).flat()).toHaveLength(programme.performance.sounds.length);
      for (const player of players) expect(heard([player]), player).toEqual({ ...everyone, [player]: [] });
      expect(heard(["low", "bass", "melody"])).toEqual({ ...everyone, low: [], bass: [], melody: [] });
      expect(Object.values(heard(players)).flat()).toEqual([]);
    }
  });

  it("stays on the same beat from one gesture to the next", () => {
    const { length } = rehearse(village, 0);
    for (const step of [0, 5, length - 1]) {
      const there = sameMoment(village, step, 0, ["theme", "tide"]);
      expect(village.tide[passageAt(village, there)].section).toBe(0);
      expect(sameMoment(village, there, 0, ["tide", "theme"])).toBe(step);
      expect(sameMoment(village, step, 0, ["light", "wheel"])).toBe(step);
    }
    expect(GESTURES.filter(isWhole)).toEqual(["tide", "loop"]);
  });

  it("samples a few steps as if they started now", () => {
    const parts: PartId[] = ["melody", "bass"];
    const sounds = sample(village, 0, 16, 32, parts);
    const all = rehearse(village, 0).sounds.filter(({ part, at }) => parts.includes(part) && at >= 16 && at < 32);
    expect(sounds.map(({ at, midi }) => [at + 16, midi])).toEqual(all.map(({ at, midi }) => [at, midi]));
    expect(sounds.length).toBeGreaterThan(2);
  });
});

describe("The sea chart", () => {
  const frame = { left: 0, right: 900, top: 0, bottom: 520 };
  it("keeps every island in sight and apart from the others, in every light", () => {
    for (const mode of MODES) {
      const spots = spotsIn(mode, 38, frame);
      expect(spots).toHaveLength(islandsOf(mode).length);
      expect(new Set(spots.map(({ id }) => id)).size).toBe(spots.length);
      for (const [index, a] of spots.entries()) {
        expect(a.x >= 38 && a.x <= 862 && a.y >= 38 && a.y <= 482, `${mode} ${a.id}`).toBe(true);
        for (const b of spots.slice(index + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${mode} ${a.id} ${b.id}`).toBeGreaterThan(76);
      }
    }
  });

  it("draws ways that leave from one shore and reach the other, and few currents", () => {
    const spots = spotsIn("major", 38, frame);
    const { along } = wayBetween(spots[0], spots[4], 40);
    expect(along(0).x).toBeCloseTo(spots[0].x);
    expect(along(1).y).toBeCloseTo(spots[4].y);
    for (const mode of MODES) {
      for (const { chord } of islandsOf(mode)) expect(currentsFrom(mode, chord, spotsIn(mode, 38, frame)).length).toBeLessThanOrEqual(3);
    }
    expect(currentsFrom("major", { degree: 4 }, spots)[0].spot.id).toBe("0");
  });
});

describe("The rosette", () => {
  it("holds the whole piece: a petal for each passage, a stone for each bar, a mark for each note sung", () => {
    for (const piece of pieces) {
      const { petals, chords, notes, threads } = rosetteOf(piece);
      const { sounds, length } = perform(piece);
      expect(petals).toHaveLength(piece.tide.length);
      expect(chords).toHaveLength(length / barOf(piece.meter));
      expect(notes, piece.name).toHaveLength(sounds.filter(({ part }) => part === "melody").length);
      expect(notes.every(({ from, to }) => from >= 0 && to <= 1.0001 && from < to)).toBe(true);
      expect([...petals, ...threads, ...chords.map(({ shape }) => shape), ...notes.map(({ shape }) => shape)].join()).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe("The pieces kept by the browser", () => {
  beforeEach(() => window.localStorage.clear());

  it("come back as they were, the last one touched first", () => {
    const [a, b] = [{ ...village, id: "a", updatedAt: 1 }, { ...startPiece("cave", "Grotte"), id: "b", updatedAt: 2 }];
    expect([keepPiece(a), keepPiece(b)]).toEqual([true, true]);
    expect(listPieces()).toEqual([b, a]);
    expect(findPiece("a")).toEqual(a);
    forgetPiece("a");
    expect([findPiece("a"), listPieces()]).toEqual([null, [b]]);
  });

  it("never give way to older work", () => {
    const [older, newer] = [{ ...village, name: "Before", updatedAt: 1 }, { ...village, name: "After", updatedAt: 2 }];
    expect([keepPiece(newer), keepPiece(older)]).toEqual([true, true]);
    expect(findPiece(village.id)).toEqual(newer);
  });

  it("make room beside them for another version that comes from a file", () => {
    const [here, file] = [{ ...village, name: "Here", updatedAt: 2 }, { ...village, name: "File", updatedAt: 1 }];
    expect(welcome(here)).toEqual(here);
    expect(welcome(here), "the same version twice").toEqual(here);
    expect(listPieces()).toEqual([here]);
    const guest = welcome(file)!;
    expect(guest).toEqual({ ...file, id: guest.id });
    expect(listPieces()).toEqual([here, guest]);
  });

  it("leave alone what they cannot read, and say when there is no room", () => {
    const later = { version: 2, id: "later" };
    window.localStorage.setItem("museeka.studio.pieces.v1", JSON.stringify({ later }));
    keepPiece({ ...village, id: "a" });
    expect(listPieces().map(({ id }) => id)).toEqual(["a"]);
    expect(welcome({ ...village, id: "later" })!.id).not.toBe("later");
    expect(JSON.parse(window.localStorage.getItem("museeka.studio.pieces.v1")!).later).toEqual(later);
    window.localStorage.setItem("museeka.studio.pieces.v1", "nonsense");
    expect(listPieces()).toEqual([]);
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect([keepPiece(village), welcome(village)]).toEqual([false, null]);
    full.mockRestore();
  });
});
