import { perform } from "../perform";
import { layersOf, type Piece } from "../piece";
import { beatOf, stepSeconds } from "../rhythm";
import { isShady, signatureOf } from "../theory";
import { PROGRAMS } from "../voices";

/** Ticks in a sixteenth note. */
const TICKS = 120;
const DRUM_CHANNEL = 9;

const text = (value: string) => [...new TextEncoder().encode(value)];
const number = (value: number, bytes: number) => Array.from({ length: bytes }, (_, index) => (value >> (8 * (bytes - 1 - index))) & 255);
/** A number of any size, seven bits at a time: all bytes but the last say that another follows. */
const long = (value: number): number[] => (value < 128 ? [value] : [...long(value >> 7).map((byte) => byte | 128), value & 127]);
const meta = (type: number, data: number[]) => [255, type, ...long(data.length), ...data];
const chunk = (name: string, data: number[]) => [...text(name), ...number(data.length, 4), ...data];

type Message = { tick: number; data: number[] };

function trackOf(messages: Message[]): number[] {
  let before = 0;
  const data = [...messages]
    .sort((a, b) => a.tick - b.tick)
    .flatMap(({ tick, data }) => {
      const wait = tick - before;
      before = tick;
      return [...long(wait), ...data];
    });
  return chunk("MTrk", [...data, 0, ...meta(0x2f, [])]);
}

/** Writes a piece as a MIDI file, one track per part, without the tiny delays of its players. */
export function writeMidi(piece: Piece): Uint8Array<ArrayBuffer> {
  const { name, mode, meter, tempo } = piece;
  const [beats, unit] = meter.split("/").map(Number);
  const conductor = [
    meta(0x03, text(name)),
    // MIDI counts in quarter notes, whatever the beat of the piece.
    meta(0x51, number(Math.round(4e6 * stepSeconds(meter, tempo)), 3)),
    meta(0x58, [beats, Math.log2(unit), 6 * beatOf(meter), 8]),
    meta(0x59, [signatureOf(piece) & 255, isShady(mode) ? 1 : 0])
  ];
  const { sounds } = perform(piece);
  const tracks = layersOf(piece).map(({ id, voice }, index) => {
    const channel = id === "drums" ? DRUM_CHANNEL : index;
    return trackOf([
      { tick: 0, data: meta(0x03, text(id)) },
      { tick: 0, data: [0xc0 | channel, PROGRAMS[voice]] },
      ...sounds
        .filter(({ part }) => part === id)
        .flatMap(({ at, length, midi, velocity }) => [
          { tick: at * TICKS, data: [0x90 | channel, midi, Math.max(1, Math.round(velocity * 127))] },
          { tick: Math.round((at + length) * TICKS), data: [0x80 | channel, midi, 0] }
        ])
    ]);
  });
  return new Uint8Array([
    ...chunk("MThd", [...number(1, 2), ...number(tracks.length + 1, 2), ...number(4 * TICKS, 2)]),
    ...trackOf(conductor.map((data) => ({ tick: 0, data }))),
    ...tracks.flat()
  ]);
}
