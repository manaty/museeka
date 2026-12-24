import { LESSONS, PHRASE, phraseOf, type LessonId } from "../../compose/lessons";
import { climb, scaleOf } from "../../compose/theory";
import { tint } from "../compose/drawing";

const { tonic, mode } = phraseOf(new Set(), "phrase", "");
/** The colour of the note a lesson lights. */
export const colorOf = (id: LessonId) => tint((tonic + climb(scaleOf(mode), PHRASE[id])) % 12, 0.82);

/** The lessons whose note is lit in this browser. */
const KEY = "museeka.studio.lessons.v1";
const lit = new Set<LessonId>();

export function litLessons(): Set<LessonId> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(kept)) for (const id of LESSONS) if (kept.includes(id)) lit.add(id);
  } catch {
    // Remembered until the page closes.
  }
  return new Set(lit);
}

export function lightLesson(id: LessonId): void {
  litLessons();
  lit.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...lit]));
  } catch {
    // The same.
  }
}
