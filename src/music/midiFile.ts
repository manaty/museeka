/** Something that happens on a track, at a moment counted in ticks. */
export type Message = { tick: number; data: number[] };

const text = (value: string) => [...new TextEncoder().encode(value)];
const number = (value: number, bytes: number) => Array.from({ length: bytes }, (_, index) => (value >> (8 * (bytes - 1 - index))) & 255);
/** A number of any size, seven bits at a time: all bytes but the last say that another follows. */
const long = (value: number): number[] => (value < 128 ? [value] : [...long(value >> 7).map((byte) => byte | 128), value & 127]);
const meta = (type: number, data: number[]) => [255, type, ...long(data.length), ...data];
const chunk = (name: string, data: number[]) => [...text(name), ...number(data.length, 4), ...data];

export const textOf = (value: string) => meta(0x01, text(value));
export const lyricOf = (syllable: string) => meta(0x05, text(syllable));
export const nameOf = (name: string) => meta(0x03, text(name));
/** MIDI counts in quarter notes, whatever the beat of the music. */
export const quarterOf = (seconds: number) => meta(0x51, number(Math.round(seconds * 1e6), 3));
export const meterOf = (beats: number, unit: number, clicks = 24) => meta(0x58, [beats, Math.log2(unit), clicks, 8]);
/** Sharps, or flats when below zero. */
export const keyOf = (signs: number, minor: boolean) => meta(0x59, [signs & 255, minor ? 1 : 0]);
export const programOf = (channel: number, program: number) => [0xc0 | channel, program];

/** A note, from the moment it is struck to the moment it is let go. `velocity` goes from 0 to 1. */
export const noteOf = (channel: number, midi: number, velocity: number, from: number, to: number): Message[] => [
  { tick: from, data: [0x90 | channel, midi, Math.max(1, Math.round(velocity * 127))] },
  { tick: to, data: [0x80 | channel, midi, 0] }
];

const strikes = ({ data }: Message) => Number(data[0] >> 4 === 9);

function trackOf(messages: Message[]): number[] {
  let before = 0;
  const data = [...messages]
    // A key is let go before it is struck again, or the new note would be cut at once.
    .sort((a, b) => a.tick - b.tick || strikes(a) - strikes(b))
    .flatMap(({ tick, data }) => {
      const wait = tick - before;
      before = tick;
      return [...long(wait), ...data];
    });
  return chunk("MTrk", [...data, 0, ...meta(0x2f, [])]);
}

/** Writes a MIDI file. The first track is for the tempo and the meter, the others for the notes. `quarter`: ticks in a quarter note. */
export function midiFile(quarter: number, tracks: Message[][]): Uint8Array<ArrayBuffer> {
  return new Uint8Array([...chunk("MThd", [...number(1, 2), ...number(tracks.length, 2), ...number(quarter, 2)]), ...tracks.flatMap(trackOf)]);
}
