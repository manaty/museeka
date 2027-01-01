// @vitest-environment node
import { describe, expect, it } from "vitest";
import { soundTrackOf } from "../../src/hearing/movie";

const letters = (text: string) => [...text].map((letter) => letter.charCodeAt(0));
const long = (...numbers: number[]) => numbers.flatMap((number) => [24, 16, 8, 0].map((shift) => (number >>> shift) & 255));
const box = (name: string, ...inside: number[][]) => [...long(8 + inside.flat().length), ...letters(name), ...inside.flat()];

/** What the sound is made of: seven frames, two by two at first, then one by one. */
const FRAMES = [5, 9, 4, 6, 8, 3, 7].map((length, frame) => Array.from({ length }, (_, at) => 10 * (frame + 1) + at));
const RUNS = [FRAMES.slice(0, 2), FRAMES.slice(2, 4), [FRAMES[4]], [FRAMES[5]], [FRAMES[6]]];
const DESCRIBED = box("esds", long(0), [3, 25, 0, 1, 0, 4, 17, 0x40, 21], long(0, 0, 0), [5, 2, 0x12, 0x08]);
const PICTURE = Array<number>(5000).fill(255);

/** How a film may be written. */
type Film = { listFirst?: boolean; quickTime?: boolean; far?: boolean; late?: boolean; inPieces?: boolean; sound?: string };

function film({ listFirst, quickTime, far, late, inPieces, sound = "mp4a" }: Film = {}): Blob {
  const track = (kind: string, entry: number[], runs: number[][][], from: number[]) => {
    const sizes = runs.flat().map(({ length }) => length);
    const table = box(
      "stbl",
      box("stsd", long(0, 1), entry),
      box("stts", long(0, 1, sizes.length, 1024)),
      box("stsc", long(0, 2, 1, 2, 1, 3, 1, 1)),
      box("stsz", long(0, 0, sizes.length, ...sizes)),
      far ? box("co64", long(0, from.length, ...from.flatMap((place) => [0, place]))) : box("stco", long(0, from.length, ...from))
    );
    const clock = late ? box("mdhd", [1, 0, 0, 0], long(0, 0, 0, 0, 1000, 0, 4500, 0)) : box("mdhd", long(0, 0, 0, 1000, 4500, 0));
    return box("trak", box("tkhd", long(7)), box("mdia", clock, box("hdlr", long(0, 0), letters(kind), long(0)), box("minf", table)));
  };
  const entry = quickTime ? box(sound, long(0, 1), [0, 1, 0, 0], long(0), [0, 2, 0, 16, 255, 254, 0, 0], long(44100 * 65536), long(0, 0, 0, 0), box("wave", box("frma", letters("mp4a")), DESCRIBED, long(8, 0))) : box(sound, long(0, 1, 0, 0), [0, 2, 0, 16], long(0, 44100 * 65536), DESCRIBED);
  const kind = box("ftyp", letters(quickTime ? "qt  " : "isom"), long(0));
  // A picture goes before each run of sound.
  const media = RUNS.flatMap((run) => [...PICTURE, ...run.flat()]);
  const list = (start: number) => {
    const places = RUNS.map((_, run) => start + PICTURE.length * (run + 1) + RUNS.slice(0, run).flat(2).length);
    const pictures = track("vide", box("avc1", long(0, 1)), RUNS.map(() => [PICTURE]), places.map((place) => place - PICTURE.length));
    const other = track("soun", box("sowt", long(0, 1)), RUNS, places);
    return box("moov", box("mvhd", long(1, 2, 3)), pictures, other, track("soun", entry, inPieces ? [] : RUNS, inPieces ? [] : places));
  };
  const head = late ? [...long(1), ...letters("mdat"), ...long(0, media.length + 16)] : [...long(listFirst ? 0 : media.length + 8), ...letters("mdat")];
  const parts = listFirst ? [kind, list(kind.length + list(0).length + head.length), head, media] : [kind, box("wide"), head, media, list(kind.length + 8 + head.length)];
  return new Blob(parts.map((part) => Uint8Array.from(part)));
}

/** The numbers in a box of the file, after what comes first in it. */
function numbersIn(bytes: Buffer, name: string): number[] {
  const at = bytes.indexOf(name);
  return Array.from({ length: (bytes.readUInt32BE(at - 4) - 12) / 4 }, (_, index) => bytes.readUInt32BE(at + 8 + 4 * index));
}

describe("The sound of a film", () => {
  it("is taken out of it, wherever its list is and however it was written", async () => {
    for (const how of [{}, { listFirst: true }, { quickTime: true }, { quickTime: true, late: true, far: true }, { listFirst: true, far: true }] satisfies Film[]) {
      const track = await soundTrackOf(film(how));
      expect(track?.seconds, JSON.stringify(how)).toBe(4.5);
      const bytes = Buffer.from(await (await track!.sound()).arrayBuffer());
      const [, , ...sizes] = numbersIn(bytes, "stsz");
      let [, at] = numbersIn(bytes, "stco");
      expect(numbersIn(bytes, "stsc")).toEqual([1, 1, FRAMES.length, 1]);
      expect(sizes.map((size) => [...bytes.subarray(at, (at += size))])).toEqual(FRAMES);
      expect(at).toBe(bytes.length);
      expect(bytes.indexOf(Buffer.from(DESCRIBED))).toBeGreaterThan(0);
      expect(bytes.subarray(4, 12).toString()).toBe("ftypM4A ");
      expect(bytes.length).toBeLessThan(PICTURE.length);
    }
  });

  it("is read a few times only, however many pieces it is in, and not before it is asked for", async () => {
    const whole = film();
    let times = 0;
    const counted = Object.assign(new Blob([whole]), { slice: (...part: [number, number]) => (times++, whole.slice(...part)) });
    const track = await soundTrackOf(counted);
    const before = times;
    expect((await track!.sound()).size).toBeGreaterThan(FRAMES.flat().length);
    expect(times - before).toBe(1);
  });

  it("is nothing when there is none that can be taken out", async () => {
    const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, ...Array<number>(60).fill(1)]);
    for (const file of [film({ inPieces: true }), film({ sound: "samr" }), new Blob([]), new Blob(["not a film"]), new Blob([webm]), new Blob([new Uint8Array(64)])]) expect(await soundTrackOf(file)).toBeNull();
  });
});
