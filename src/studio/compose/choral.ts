import { perform } from "../../compose/perform";
import type { Piece } from "../../compose/piece";
import { barOf } from "../../compose/rhythm";
import { sing, type Choir } from "../../compose/singing/score";
import type { Programme } from "../../compose/sound/player";

/** Audition and export the same passage. During rehearsal separate faders can cut a held vowel. */
export function rehearsal(
  piece: Piece,
  index: number,
  choir: Choir,
  tempo: number,
  solo: number,
  backing: boolean,
  measure: number,
  live: boolean
): Programme {
  const block = piece.tide[index],
    bar = barOf(piece.meter);
  const size = piece.sections[block.section].chords.length * bar;
  const local = { ...piece, tempo, tide: [{ ...block, choir: undefined }] };
  const start = measure < 0 ? 0 : measure * bar;
  const length = measure < 0 ? size : bar;
  const excerpt = <T extends { at: number; length: number }>(notes: T[]) =>
    notes
      .filter((n) => n.at < start + length && n.at + n.length > start)
      .map((n) => {
        const at = Math.max(start, n.at);
        return { ...n, at: at - start, length: Math.min(n.at + n.length, start + length) - at };
      });
  const voices = live ? { ...choir, lines: choir.lines.map((l) => ({ ...l, on: true, level: 1 })) } : choir;
  const vocals = excerpt(sing(voices, piece.meter, piece.swing, size, 0, live ? -1 : solo));
  const deskLevels = live ? choir.lines.map((l, i) => ((solo < 0 ? l.on : solo === i) ? l.level : 0)) : undefined;
  const sounds = backing ? excerpt(perform(local).sounds) : [];
  return { piece: local, deskLevels, performance: { sounds, vocals, length } };
}
