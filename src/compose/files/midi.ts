import { desks } from "../singing/score";
import { textOf, lyricOf, keyOf, meterOf, midiFile, nameOf, noteOf, programOf, quarterOf } from "../../music/midiFile";
import { DRUMS, perform } from "../perform";
import { layersOf, type Piece } from "../piece";
import { beatOf, stepSeconds } from "../rhythm";
import { isShady, signatureOf } from "../theory";
import { PROGRAMS, type VoiceId } from "../voices";

/** Ticks in a sixteenth note. */
const TICKS = 120;
const DRUM_CHANNEL = 9;

/** What some kits strike where the others have a drum, a hi-hat or a wood block: congas, maracas and a cowbell, a ride cymbal, a clap. */
const STRUCK: Partial<Record<VoiceId, Record<number, number>>> = {
  bell: { [DRUMS.low]: 64, [DRUMS.bright]: 63, [DRUMS.grain]: 70, [DRUMS.wood]: 56 },
  jazz: { [DRUMS.grain]: 51, [DRUMS.wood]: 44 },
  club: { [DRUMS.bright]: 39, [DRUMS.wood]: 46 }
};

/** Writes a piece as a MIDI file, one track per part, without the tiny delays of its players. */
export function writeMidi(piece: Piece, youtubeUrl?: string): Uint8Array<ArrayBuffer> {
  const { name, mode, meter, tempo } = piece;
  const [beats, unit] = meter.split("/").map(Number);
  const conductor = [nameOf(name), quarterOf(4 * stepSeconds(meter, tempo)), meterOf(beats, unit, 6 * beatOf(meter)), keyOf(signatureOf(piece), isShady(mode))];
  if (youtubeUrl) conductor.push(textOf(youtubeUrl));
  const { sounds, vocals } = perform(piece);
  const tracks = layersOf(piece).map(({ id, voice }, index) => {
    const channel = id === "drums" ? DRUM_CHANNEL : index;
    return [
      { tick: 0, data: nameOf(id) },
      { tick: 0, data: programOf(channel, PROGRAMS[voice]) },
      ...sounds.filter(({ part }) => part === id).flatMap(({ at, length, midi, velocity }) => noteOf(channel, STRUCK[voice]?.[midi] ?? midi, velocity, Math.round(at * TICKS), Math.round((at + length) * TICKS)))
    ];
  });
  for (const [d, name] of desks.entries()) {
    const line = vocals?.filter(n => n.desk === d);
    if (!line?.length) continue;
    const channel = 10 + d;
    tracks.push([{tick:0, data:nameOf(name)}, {tick:0,data:programOf(channel,52)}, ...line.flatMap(n => {
      const tick = Math.round(n.at*TICKS);
      return [{tick,data:lyricOf(n.syllable.text)}, ...noteOf(channel,n.midi,n.level,tick,Math.round((n.at+n.length)*TICKS))];
    })]);
  }
  return midiFile(4 * TICKS, [conductor.map((data) => ({ tick: 0, data })), ...tracks]);
}
