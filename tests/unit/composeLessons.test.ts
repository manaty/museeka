import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LESSONS, lessonOf, PHRASE, phraseOf, type LessonId } from "../../src/compose/lessons";
import { melodyOf } from "../../src/compose/melody";
import { rehearse } from "../../src/compose/perform";
import { readPiece, type Piece } from "../../src/compose/piece";
import { stepName } from "../../src/compose/theory";

const missed = (id: LessonId, piece: Piece) => {
  const { goals } = lessonOf(id);
  return Object.keys(goals).filter((goal) => !goals[goal](piece));
};

/** The notes of a melody, as a singer would name them. */
const sung = (piece: Piece) =>
  melodyOf(piece, piece.sections[0])
    .map(({ step }) => stepName(piece, step, "en"))
    .join(" ");

describe("the lessons", () => {
  it.each(LESSONS)("'%s' starts from a piece that lacks what its last version has", (id) => {
    const { versions, start } = lessonOf(id);
    expect(missed(id, start)).not.toEqual([]);
    expect(missed(id, versions.at(-1)!)).toEqual([]);
    expect(versions).toContain(start);
  });

  it.each(LESSONS)("'%s' is illustrated by a tune that follows it", (id) => {
    expect(missed(id, lessonOf(id).famous)).toEqual([]);
  });

  it.each(LESSONS)("'%s' only holds pieces that the Studio can keep and open again", (id) => {
    const { versions, famous } = lessonOf(id);
    for (const piece of [...versions, famous]) expect(readPiece(JSON.parse(JSON.stringify(piece)))).toEqual(piece);
  });

  it("let the music go on from one version to the other", () => {
    for (const id of LESSONS) expect(new Set(lessonOf(id).versions.map((piece) => piece.id)).size, id).toBe(1);
  });

  it("change one thing at a time: the tune of the first lesson keeps its line when the light changes", () => {
    const [noon, dusk] = lessonOf("light").versions;
    expect(dusk.sections).toEqual(noon.sections);
    expect([noon.mode, dusk.mode]).toEqual(["major", "minor"]);
  });

  it("quote the tunes everyone knows to the note", () => {
    expect(sung(lessonOf("line").famous)).toBe("F♯ F♯ G A A G F♯ E D D E F♯ F♯ E E F♯ F♯ G A A G F♯ E D D E F♯ E D D");
    expect(sung(lessonOf("rhythm").famous)).toBe("C D C B♭ A F F C F");
    expect(sung(lessonOf("journey").famous)).toBe("F♯ E D C♯ B A B C♯");
    expect(sung(lessonOf("wheel").famous)).toBe("D F♯ A A A A F♯ F♯ D D F♯ A A A A G G C♯");
    expect(sung(lessonOf("light").famous)).toMatch(/^F♯ B C♯ D E F♯ D F♯ D F♯ B D B G D B E D C♯ F♯ /);
  });
});

describe("the phrase the lessons light", () => {
  const melody = (piece: Piece) => rehearse(piece, 0).sounds.filter(({ part, at }) => part === "melody" && at < 32);

  it("sings the notes lit so far, each in its place", () => {
    const some = melody(phraseOf(new Set(["journey", "tide"]), "phrase", ""));
    expect(some.map(({ at }) => at)).toEqual([4, 28]);
    const whole = melody(phraseOf(new Set(LESSONS), "phrase", ""));
    expect(whole).toHaveLength(8);
    expect(whole.at(-1)!.midi - whole[0].midi).toBe(12);
    expect(whole.map(({ midi }) => midi)).toEqual(expect.arrayContaining(some.map(({ midi }) => midi)));
  });

  it("is a piece that the Studio can keep and open again", () => {
    const piece = phraseOf(new Set(LESSONS), "piece_1", "Ma première phrase");
    expect(readPiece(JSON.parse(JSON.stringify(piece)))).toEqual(piece);
    expect(piece.sections[0].theme.map(({ step }) => step)).toEqual(LESSONS.map((id) => PHRASE[id]));
  });
});

describe("the words of the lessons", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(["fr-FR", "en-US"])("name every version and every goal (%s)", async (language) => {
    vi.resetModules();
    vi.spyOn(navigator, "language", "get").mockReturnValue(language);
    const { words } = await import("../../src/studio/learn/words");
    for (const id of LESSONS) {
      const { versions, goals } = lessonOf(id);
      expect(words.lessons[id].versions, id).toHaveLength(versions.length);
      expect(Object.keys(words.lessons[id].goals), id).toEqual(Object.keys(goals));
    }
  });
});

describe("the notes already lit", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });
  afterEach(() => vi.restoreAllMocks());
  const open = () => import("../../src/studio/learn/progress");

  it("are found again at the next visit, whatever else the browser holds there", async () => {
    const first = await open();
    first.lightLesson("tide");
    first.lightLesson("light");
    vi.resetModules();
    expect([...(await open()).litLessons()].sort()).toEqual(["light", "tide"]);
    window.localStorage.setItem("museeka.studio.lessons.v1", '{"light":true}');
    vi.resetModules();
    expect((await open()).litLessons().size).toBe(0);
  });

  it("stay lit until the page closes in a browser that keeps nothing", async () => {
    for (const method of ["getItem", "setItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("denied", "SecurityError");
      });
    }
    const { lightLesson, litLessons } = await open();
    lightLesson("wheel");
    expect([...litLessons()]).toEqual(["wheel"]);
  });
});
