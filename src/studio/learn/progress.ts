import { GENRES } from "../../compose/genres";
import { LESSONS, PHRASE, phraseOf, type LessonId } from "../../compose/lessons";
import { climb, scaleOf } from "../../compose/theory";
import { tint } from "../compose/drawing";

const { tonic, mode } = phraseOf(new Set(), "phrase", "");
/** The colour of the note a lesson lights. */
export const colorOf = (id: LessonId) => tint((tonic + climb(scaleOf(mode), PHRASE[id])) % 12, 0.82);

/** Remembers in this browser which stages of a way are behind. */
function journal<Id extends string>(key: string, stages: readonly Id[]) {
  const done = new Set<Id>();
  function read(): Set<Id> {
    try {
      const kept: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(kept)) for (const id of stages) if (kept.includes(id)) done.add(id);
    } catch {
      // Remembered until the page closes.
    }
    return new Set(done);
  }
  function add(id: Id): void {
    read();
    done.add(id);
    try {
      localStorage.setItem(key, JSON.stringify([...done]));
    } catch {
      // The same.
    }
  }
  return { read, add };
}

/** The lessons whose note is lit. */
export const { read: litLessons, add: lightLesson } = journal("museeka.studio.lessons.v1", LESSONS);
/** The genres that have been found again by hand. */
export const { read: foundGenres, add: findGenre } = journal("museeka.studio.genres.v1", GENRES);
