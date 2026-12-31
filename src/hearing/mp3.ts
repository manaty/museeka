/** Thousands of bits in a second of a frame, by their place in the list: first for the version 1 of the format, then for the others. */
const PACES = [
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
];
/** Samples in a second of version 1. Version 2 has half as many, version 2.5 a quarter. */
const RATES = [44100, 48000, 32000];

/** The frame that starts at some place of a file: how many bytes it takes, and how many seconds it lasts. */
function frameAt(bytes: Uint8Array, at: number): { size: number; seconds: number } | null {
  if (bytes[at] !== 0xff || (bytes[at + 1] & 0xe6) !== 0xe2) return null;
  const version = [2.5, 0, 2, 1][(bytes[at + 1] >> 3) & 3];
  const pace = PACES[version === 1 ? 0 : 1][bytes[at + 2] >> 4];
  const rate = RATES[(bytes[at + 2] >> 2) & 3] / { 1: 1, 2: 2, 2.5: 4 }[version]!;
  if (!version || !pace || !rate) return null;
  const samples = version === 1 ? 1152 : 576;
  return { size: Math.floor((samples * pace * 125) / rate) + ((bytes[at + 2] >> 1) & 1), seconds: samples / rate };
}

/** Where the music starts: after the title, the names and the cover. */
function afterTags(bytes: Uint8Array): number {
  let at = 0;
  while (bytes[at] === 0x49 && bytes[at + 1] === 0x44 && bytes[at + 2] === 0x33) at += 10 + bytes.subarray(at + 6, at + 10).reduce((size, byte) => size * 128 + byte, 0);
  return at;
}

/**
 * Seconds of music in an MP3 file, counted frame by frame; nothing if there is none. Browsers guess them
 * from the first frame, or believe what the file says of itself, and can be wrong by many minutes.
 */
export function secondsOfMp3(bytes: Uint8Array): number | undefined {
  let [seconds, known] = [0, false];
  for (let at = afterTags(bytes); at < bytes.length; ) {
    const frame = frameAt(bytes, at);
    const next = frame ? at + frame.size : Infinity;
    // Anything can look like a frame, but not like two in a row.
    known = next <= bytes.length && (known || next === bytes.length || frameAt(bytes, next) !== null);
    seconds += known ? frame!.seconds : 0;
    at = known ? next : at + 1;
  }
  return seconds || undefined;
}
