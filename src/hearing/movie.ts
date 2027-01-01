/** A piece of an MP4 or QuickTime file: its name, and where what it holds begins and ends. */
type Box = { type: string; from: number; to: number };

/** The list of all there is in a film is shorter than this, or the file is not what it says. In bytes. */
const LONGEST_LIST = 2 ** 27;

const bytesOf = (data: DataView, from: number, to: number) => new Uint8Array(data.buffer as ArrayBuffer, data.byteOffset + from, to - from);
const lettersOf = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));

/** The box that begins there. A very large one tells its size after its name, and the last one may not tell it at all. */
function boxAt(data: DataView, at: number, end: number): Box {
  const size = data.getUint32(at);
  const head = size === 1 ? 16 : 8;
  const to = at + (size === 0 ? end - at : size === 1 ? Number(data.getBigUint64(at + 8)) : size);
  return { type: String.fromCharCode(...bytesOf(data, at + 4, at + 8)), from: at + head, to: Math.max(to, at + head) };
}

function boxesIn(data: DataView, { from, to }: Pick<Box, "from" | "to">): Box[] {
  const boxes: Box[] = [];
  for (let at = from; at + 8 <= to; at = boxes[boxes.length - 1].to) boxes.push(boxAt(data, at, to));
  return boxes;
}

/** Follows the names down to a box. */
function boxIn(data: DataView, box: Pick<Box, "from" | "to">, ...names: string[]): Box | undefined {
  const [name, ...others] = names;
  const found = boxesIn(data, box).find(({ type }) => type === name);
  return found && others.length > 0 ? boxIn(data, found, ...others) : found;
}

/** The list of all there is in a film. It comes after the pictures when the camera wrote it last. */
async function listOf(file: Blob): Promise<DataView | null> {
  for (let at = 0; at + 8 <= file.size; ) {
    const head = new DataView(await new Blob([file.slice(at, at + 16), new Uint8Array(8)]).arrayBuffer());
    const { type, from, to } = boxAt(head, 0, file.size - at);
    if (type === "moov") return to < LONGEST_LIST ? new DataView(await file.slice(at + from, at + to).arrayBuffer()) : null;
    at += to;
  }
  return null;
}

/** Where a sound is in the film, a little after each picture. */
function runsOf(data: DataView, table: Box): Array<{ from: number; to: number }> {
  const numbersOf = (type: string) => boxIn(data, table, type)!.from + 4;
  const [sizes, groups] = [numbersOf("stsz"), numbersOf("stsc")];
  const same = data.getUint32(sizes);
  const near = Boolean(boxIn(data, table, "stco"));
  const places = numbersOf(near ? "stco" : "co64");
  let frame = 0;
  let group = 0;
  return Array.from({ length: data.getUint32(places) }, (_, run) => {
    while (group + 1 < data.getUint32(groups) && data.getUint32(groups + 4 + 12 * (group + 1)) <= run + 1) group++;
    const from = near ? data.getUint32(places + 4 + 4 * run) : Number(data.getBigUint64(places + 4 + 8 * run));
    let to = from;
    for (const last = frame + data.getUint32(groups + 8 + 12 * group); frame < last; frame++) to += same || data.getUint32(sizes + 8 + 4 * frame);
    return { from, to };
  });
}

/** Pieces nearer than this are read together with what is between them, and so much at a time at most: there may be thousands of them. In bytes. */
const NEAR = 2 ** 18;
const AT_ONCE = 2 ** 23;

/** Pieces of a file, one after the other. */
async function joined(file: Blob, pieces: Array<{ from: number; to: number }>): Promise<Uint8Array<ArrayBuffer>> {
  const whole = new Uint8Array(pieces.reduce((sum, { from, to }) => sum + to - from, 0));
  let filled = 0;
  for (let next = 0; next < pieces.length; ) {
    const { from: start } = pieces[next];
    let last = next;
    const isNear = ({ from, to }: (typeof pieces)[number]) => from >= pieces[last].to && from - pieces[last].to < NEAR && to - start < AT_ONCE;
    while (last + 1 < pieces.length && isNear(pieces[last + 1])) last++;
    const read = new Uint8Array(await file.slice(start, pieces[last].to).arrayBuffer());
    for (; next <= last; next++) {
      const { from, to } = pieces[next];
      whole.set(read.subarray(from - start, to - start), filled);
      filled += to - from;
    }
  }
  return whole;
}

/** A new box around bytes, or around numbers of four bytes. */
function box(type: string, ...inside: Array<Uint8Array | number[]>): Uint8Array<ArrayBuffer> {
  const parts = inside.map((part) => (Array.isArray(part) ? Uint8Array.from(part.flatMap((number) => [number >>> 24, number >>> 16, number >>> 8, number])) : part));
  const whole = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 8));
  new DataView(whole.buffer).setUint32(0, whole.length);
  whole.set(lettersOf(type), 4);
  let at = 8;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/** How the sound was written, in the words of an MP4: QuickTime has its own, which not every browser knows. Nothing if it is not AAC. */
function writingOf(data: DataView, table: Box): Uint8Array | null {
  const entry = boxesIn(data, { ...boxIn(data, table, "stsd")!, from: boxIn(data, table, "stsd")!.from + 8 })[0];
  const version = entry?.type === "mp4a" ? data.getUint16(entry.from + 8) : 2;
  if (version > 1) return null;
  const more = { from: entry.from + 28 + 16 * version, to: entry.to };
  const described = boxIn(data, more, "esds") ?? boxIn(data, more, "wave", "esds");
  if (!described) return null;
  const channels = data.getUint32(entry.from + 16);
  const rate = data.getUint32(entry.from + 24);
  return box("stsd", [0, 1], box("mp4a", [0, 1, 0, 0, channels, 0, rate], bytesOf(data, described.from - 8, described.to)));
}

/** A sound that can be taken out of a file, and how long it lasts, if anybody can tell before it is read. */
export type Track = { seconds?: number; sound: () => Promise<Blob> };

/**
 * The sound of a film as a file of its own, without the pictures: they weigh a hundred times more, and some browsers
 * cannot look past them. Nothing if the file is not an MP4 or a QuickTime film, or if its sound is not AAC.
 */
export async function soundTrackOf(file: Blob): Promise<Track | null> {
  const data = await listOf(file);
  if (!data) return null;
  const all = { from: 0, to: data.byteLength };
  const copy = (inside: Pick<Box, "from" | "to">, ...names: string[]) => {
    const found = boxIn(data, inside, ...names);
    return found ? bytesOf(data, found.from - 8, found.to) : new Uint8Array();
  };
  for (const track of boxesIn(data, all).filter(({ type }) => type === "trak")) {
    const table = boxIn(data, track, "mdia", "minf", "stbl");
    const writing = table && writingOf(data, table);
    const runs = writing ? runsOf(data, table) : [];
    if (!writing || runs.length === 0) continue; // a film in pieces keeps its lists elsewhere
    const clock = boxIn(data, track, "mdia", "mdhd")!.from;
    const late = data.getUint8(clock) === 1;
    const seconds = (late ? Number(data.getBigUint64(clock + 24)) : data.getUint32(clock + 16)) / data.getUint32(clock + (late ? 20 : 12));

    const kind = box("ftyp", lettersOf("M4A \0\0\0\0M4A mp42isom"));
    const frames = data.getUint32(boxIn(data, table!, "stsz")!.from + 8);
    // All in one run, which begins after this very list.
    const list = (start: number): Uint8Array<ArrayBuffer> => {
      const places = box("stbl", writing, copy(table!, "stts"), box("stsc", [0, 1, 1, frames, 1]), copy(table!, "stsz"), box("stco", [0, 1, start]));
      const inside = box("minf", box("smhd", [0, 0]), box("dinf", box("dref", [0, 1], box("url ", [1]))), places);
      const media = box("mdia", copy(track, "mdia", "mdhd"), box("hdlr", [0, 0], lettersOf("soun"), [0, 0, 0, 0]), inside);
      return box("moov", copy(all, "mvhd"), box("trak", copy(track, "tkhd"), copy(track, "edts"), media));
    };
    const sound = async () => new Blob([kind, list(kind.length + list(0).length + 8), box("mdat", await joined(file, runs))]);
    return { seconds, sound };
  }
  return null;
}
