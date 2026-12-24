export type File = { name: string; bytes: Uint8Array<ArrayBuffer> };

const CHECKS = Uint32Array.from({ length: 256 }, (_, byte) => {
  let check = byte;
  for (let bit = 0; bit < 8; bit++) check = check & 1 ? (check >>> 1) ^ 0xedb88320 : check >>> 1;
  return check;
});

function checksum(bytes: Uint8Array): number {
  let check = -1;
  for (const byte of bytes) check = (check >>> 8) ^ CHECKS[(check ^ byte) & 255];
  return ~check >>> 0;
}

/** Days and hours the way DOS packed them, in two numbers of 16 bits. */
const stamp = (date: Date) => [
  (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
  ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
];

/** Writes numbers of 2 or 4 bytes one after the other, then the bytes that follow them. */
function record(fields: Array<[value: number, bytes: 2 | 4]>, after: Uint8Array = new Uint8Array()): Uint8Array<ArrayBuffer> {
  const size = fields.reduce((sum, [, bytes]) => sum + bytes, 0);
  const all = new Uint8Array(size + after.length);
  const view = new DataView(all.buffer);
  let at = 0;
  for (const [value, bytes] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  all.set(after, size);
  return all;
}

/** Gathers files in a zip archive, as they are: sound hardly gets any smaller. The parts make the archive once put end to end. */
export function zip(files: File[], date = new Date()): Uint8Array<ArrayBuffer>[] {
  const [time, day] = stamp(date);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const add = (part: Uint8Array<ArrayBuffer>) => {
    parts.push(part);
    at += part.length;
  };
  for (const { name, bytes } of files) {
    const path = new TextEncoder().encode(name);
    // Version 2.0, names in UTF-8, no compression.
    const about: Array<[number, 2 | 4]> = [
      [20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [checksum(bytes), 4], [bytes.length, 4], [bytes.length, 4], [path.length, 2], [0, 2]
    ];
    index.push(record([[0x02014b50, 4], [20, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]], path));
    add(record([[0x04034b50, 4], ...about], path));
    add(bytes);
  }
  const start = at;
  index.forEach(add);
  add(record([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [at - start, 4], [start, 4], [0, 2]]));
  return parts;
}
