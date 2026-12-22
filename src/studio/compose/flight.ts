import type { ThemeNote } from "../../compose/theme";
import { between, mix } from "./drawing";

/** The note being sung at a step, or the last one before it. */
export const noteAt = (line: ThemeNote[], now: number) => line.filter(({ at }) => at <= now).length - 1;

/** Height of the firefly: it rests on each note, then climbs or falls to the next one just in time. */
export function flight(line: ThemeNote[], now: number): number {
  const index = noteAt(line, now);
  const note = line[Math.max(0, index)];
  const next = line[index + 1];
  if (index < 0 || !next) return note?.step ?? 0;
  const share = between(((now - note.at) / (next.at - note.at) - 0.55) / 0.45, 0, 1);
  return mix(note.step, next.step, share * share * (3 - 2 * share));
}
