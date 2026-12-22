import { writeMidi } from "../../compose/files/midi";
import { extractMelodyCandidates } from "../../melody/extraction/extractor";
import { parseMidiArrayBuffer } from "../../music/midi";
import type { StoredMidi } from "../storage";
import { fileName } from "./gameKit";
import { listPieces } from "./pieces";
import { words } from "./words";

/** The pieces composed in this browser, as songs an island can grow from. */
export const composedSongs = (): StoredMidi[] =>
  listPieces().flatMap((piece) => {
    const score = parseMidiArrayBuffer(writeMidi(piece).buffer, piece.name || words.start.untitled);
    if (score.events.length === 0) return []; // nothing written yet
    return { id: piece.id, fileName: `${fileName(piece)}.mid`, importedAt: piece.updatedAt, score, melodyCandidates: extractMelodyCandidates(score, piece.id), composed: true };
  });
