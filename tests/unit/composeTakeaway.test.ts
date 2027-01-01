import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeMidi } from "../../src/compose/files/midi";
import { MuseekaMusic } from "../../src/compose/files/web/museeka-music.js";
import { zip } from "../../src/compose/files/zip";
import { CUES, cueOf, layered, withEnd } from "../../src/compose/game";
import { perform } from "../../src/compose/perform";
import { layersOf, readPiece, type Piece } from "../../src/compose/piece";
import { barOf, stepSeconds } from "../../src/compose/rhythm";
import { SCENES, startPiece } from "../../src/compose/scenes";
import type { VoiceId } from "../../src/compose/voices";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { creditsOf, fileName, kitOf, untilSilence, type Stereo } from "../../src/studio/compose/gameKit";
import { keepPiece } from "../../src/studio/compose/pieces";
import { composedSongs } from "../../src/studio/compose/songs";

const pieces = SCENES.map((id) => startPiece(id, id));
const named = pieces.map((piece): [string, Piece] => [piece.name, piece]);

describe("A piece as a score", () => {
  it.each(named)("keeps every note of '%s', at the right moment", (_name, piece) => {
    const { tempo, tracks = [] } = parseMidiArrayBuffer(writeMidi(piece).buffer, piece.name);
    const { sounds } = perform(piece);
    const step = stepSeconds(piece.meter, piece.tempo);
    expect(60 / tempo).toBeCloseTo(4 * step, 3); // MIDI counts quarter notes
    for (const { id } of layersOf(piece)) {
      const written = sounds.filter(({ part }) => part === id).map(({ at, midi }) => [at, midi]);
      const read = (tracks.find(({ name }) => name === id)?.notes ?? []).map(({ time, midi }) => [Math.round((time / step) * 100) / 100, midi]);
      const order = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1];
      expect(read.sort(order), id).toEqual(written.sort(order));
    }
  });
});

describe("An archive", () => {
  it("can be read by any program: every file is where the index says, with the checksum it says", () => {
    const text = (value: string) => new TextEncoder().encode(value);
    // The checksum of these nine digits is the test every implementation has to pass.
    const files = [{ name: "a/digits.txt", bytes: text("123456789") }, { name: "é.txt", bytes: new Uint8Array() }];
    const archive = new Uint8Array(zip(files, new Date(2026, 4, 17, 13, 45, 30)).flatMap((part) => [...part]));
    const view = new DataView(archive.buffer);
    const end = archive.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let entry = view.getUint32(end + 16, true);
    expect(entry + view.getUint32(end + 12, true)).toBe(end);
    for (const [index, { name, bytes }] of files.entries()) {
      expect(view.getUint32(entry, true)).toBe(0x02014b50);
      if (index === 0) expect(view.getUint32(entry + 16, true)).toBe(0xcbf43926);
      const path = view.getUint16(entry + 28, true);
      expect(new TextDecoder().decode(archive.slice(entry + 46, entry + 46 + path))).toBe(name);
      const start = view.getUint32(entry + 42, true);
      expect(view.getUint32(start, true)).toBe(0x04034b50);
      expect([...archive.slice(start + 30 + path, start + 30 + path + bytes.length)]).toEqual([...bytes]);
      const [time, day] = [view.getUint16(entry + 12, true), view.getUint16(entry + 14, true)];
      expect([(day >> 9) + 1980, (day >> 5) & 15, day & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2]).toEqual([2026, 5, 17, 13, 45, 30]);
      entry += 46 + path;
    }
  });
});

describe("Music for a game", () => {
  it.each(named)("lets every part of '%s' play all along, without passages that would only repeat", (_name, piece) => {
    const open = layered(piece);
    expect(open.tide.every(({ level }) => level === layersOf(piece).length)).toBe(true);
    // A section that comes back in another light is another passage.
    const names = (tide: Piece["tide"]) => tide.map(({ section, mode }) => `${section} ${mode}`);
    const order = names(open.tide);
    expect(new Set(order)).toEqual(new Set(names(piece.tide)));
    expect(order.every((name, index) => order.length === 1 || name !== order[(index + 1) % order.length])).toBe(true);
  });

  it.each(named)("lets '%s' stop: one more bar, at home", (_name, piece) => {
    const [loop, song] = [perform(piece), withEnd(piece)];
    const bar = barOf(piece.meter);
    expect(song.length).toBe(loop.length + bar);
    expect(song.sounds.slice(0, loop.sounds.length)).toEqual(loop.sounds);
    const end = song.sounds.slice(loop.sounds.length);
    expect(end.length).toBeGreaterThan(0);
    expect(end.every(({ at }) => at >= loop.length && at < song.length)).toBe(true);
    const bass = end.filter(({ part }) => part === "bass");
    if (bass.length) expect((bass[0].midi - piece.tonic) % 12).toBe(0);
  });

  it("ends with the instruments that were playing, and with nobody else", () => {
    const heard = ({ sounds }: { sounds: Array<{ part: string }> }) => new Set(sounds.map(({ part }) => part));
    for (const piece of pieces) {
      // Whoever has no pebble in the wheel has been silent all along.
      const quiet = { ...piece, wheel: Object.fromEntries(Object.entries(piece.wheel).map(([ring, lanes]) => [ring, lanes.map(() => null)])) as Piece["wheel"] };
      expect(heard(withEnd(quiet)), piece.name).toEqual(heard(perform(quiet)));
    }
  });

  it("gives every sound in the order it is heard, up to the last cymbal", () => {
    for (const piece of pieces) {
      for (const { sounds } of [withEnd(piece), ...CUES.map((id) => cueOf(piece, id).performance)]) {
        expect(sounds.every(({ at }, index) => index === 0 || at >= sounds[index - 1].at), piece.name).toBe(true);
      }
    }
  });

  it.each(CUES)("draws a short '%s' from the theme of any piece, with its own band", (id) => {
    for (const piece of pieces) {
      const cue = cueOf(piece, id);
      expect(cue.performance.length * stepSeconds(cue.piece.meter, cue.piece.tempo)).toBeLessThan(9);
      const heard = new Set(cue.performance.sounds.map(({ part }) => part));
      expect(heard.has("melody")).toBe(true);
      const band = new Set([...layersOf(piece).map(({ id }) => id), "melody"]);
      expect([...heard].every((part) => band.has(part)), piece.name).toBe(true);
    }
  });
});

/** Takes as short as a click, whose loudness can be followed. */
const flat = (level: number, frames = 400): Stereo => [new Float32Array(frames).fill(level), new Float32Array(frames).fill(-level)];

describe("A game kit", () => {
  const piece = { ...startPiece("ocean", "Marée d'équinoxe"), sections: startPiece("ocean", "").sections };
  const parts = layersOf(piece);
  const cue: Stereo = [Float32Array.from({ length: 4000 }, (_, frame) => (frame < 100 ? 0.4 : 0)), new Float32Array(4000)];
  const files = kitOf(piece, {
    rate: 1000,
    loop: flat(0.5),
    layers: parts.map((part) => ({ part, sound: flat(0.5) })),
    cues: CUES.map((id) => ({ id, sound: cue }))
  });
  const find = (name: string) => files.find((file) => file.name === `maree-d-equinoxe/${name}`)!.bytes;
  const read = (name: string) => new TextDecoder().decode(find(name));

  it("tells games what it holds, and holds what it tells", () => {
    const music = JSON.parse(read("music.json"));
    expect(music).toMatchObject({ name: "Marée d'équinoxe", tempo: piece.tempo, meter: piece.meter, sampleRate: 1000, loop: { file: "loop.wav", seconds: 0.4 } });
    expect(music.layers.map(({ id }: { id: string }) => id)).toEqual(parts.map(({ id }) => id));
    expect(music.cues.map(({ id }: { id: string }) => id)).toEqual([...CUES]);
    for (const { file } of [...music.layers, ...music.cues, music.loop]) expect(find(file).length, file).toBeGreaterThan(44);
    // Every file but the texts, the score and the players is named in music.json.
    expect(files.filter(({ name }) => name.endsWith(".wav"))).toHaveLength(1 + parts.length + CUES.length);
  });

  it("turns every sound down alike, so that the layers add up to the music without cracking", () => {
    const loudest = (name: string) => {
      const view = new DataView(find(name).buffer);
      return Math.max(...Array.from({ length: 100 }, (_, frame) => Math.abs(view.getInt16(44 + frame * 4, true)))) / 32767;
    };
    const layers = parts.map(({ id }, index) => loudest(`layers/${index + 1}-${id}.wav`));
    expect(new Set(layers.map((level) => level.toFixed(4))).size).toBe(1);
    expect(layers.reduce((sum, level) => sum + level, 0)).toBeLessThan(0.9);
    expect(loudest("loop.wav")).toBeCloseTo(layers[0], 4);
  });

  it("cuts the silence after a cue, and opens again in the Studio", () => {
    expect(JSON.parse(read("music.json")).cues[0].seconds).toBe(0.2);
    expect(readPiece(JSON.parse(read("piece.json")))).toEqual(piece);
  });

  it("credits the recordings the piece uses, and only them", () => {
    expect(creditsOf(piece)).toContain("CC BY 3.0");
    const chip = { ...piece, parts: piece.parts.map((part) => ({ ...part, on: part.id === "drums" })) };
    expect(creditsOf(chip)).not.toContain("CC BY 3.0");
    expect(read("CREDITS.txt")).toBe(creditsOf(piece));
    // A harmonica is made from a harmonium, and brass from one trumpet: the credits name who was recorded.
    const played = (voice: VoiceId) => creditsOf({ ...piece, parts: piece.parts.map((part) => (part.id === "melody" ? { ...part, voice } : { ...part, on: false })) }).split("\n")[1];
    expect(played("reeds")).toMatch(/: harmonium, /);
    expect(played("brass")).toBe(played("trumpet"));
    expect(played("electric")).toBe(played("muted"));
  });
});

describe("Files", () => {
  it("get a name any computer accepts", () => {
    const nameOf = (name: string) => fileName({ ...pieces[0], name });
    expect([nameOf("Forêt d'été"), nameOf("  ../..\\ "), nameOf(""), nameOf("夜")]).toEqual(["foret-d-ete", "museeka", "museeka", "museeka"]);
  });

  it("end soon after the last sound, and never lose any", () => {
    const [left] = untilSilence([Float32Array.from([0.5, 0, 0, 0, 0, 0]), Float32Array.from([0, 0.2, 0, 0, 0, 0])], 20);
    expect(left).toHaveLength(4);
    expect(untilSilence(flat(0.3, 50), 1000)[0]).toHaveLength(50);
  });
});

describe("Pieces as songs for an island", () => {
  beforeEach(() => window.localStorage.clear());

  it("offer what was composed here, the last one touched first", () => {
    keepPiece({ ...startPiece("cave", "Grotte"), id: "a", updatedAt: 1 });
    keepPiece({ ...startPiece("forest", ""), id: "b", updatedAt: 2 });
    const songs = composedSongs();
    expect(songs.map(({ id, composed }) => [id, composed])).toEqual([["b", true], ["a", true]]);
    expect(songs[1]).toMatchObject({ fileName: "grotte.mid" });
    const notes = songs[1].score.tracks!.flatMap(({ notes }) => notes);
    expect(notes).toHaveLength(perform(startPiece("cave", "")).sounds.length);
    expect(songs[1].melodyCandidates!.length).toBeGreaterThan(0);
  });
});

/** A gain whose last wish can be read. */
class Dial {
  value = 1;
  setTargetAtTime = vi.fn((value: number) => void (this.value = value));
  setValueAtTime = vi.fn((value: number) => void (this.value = value));
  cancelScheduledValues = vi.fn();
}
class Context {
  static last: Context;
  currentTime = 7;
  destination = {};
  sources: Array<{ buffer: unknown; loop: boolean; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; connect: () => void }> = [];
  constructor(readonly options: { sampleRate: number }) {
    Context.last = this;
  }
  createGain = () => ({ gain: new Dial(), connect: vi.fn() });
  createBufferSource = () => {
    const source = { buffer: null, loop: false, start: vi.fn(), stop: vi.fn(), connect: () => {} };
    this.sources.push(source);
    return source;
  };
  decodeAudioData = async (data: ArrayBuffer) => ({ duration: 2, data });
  resume = vi.fn(async () => {});
}

describe("The player that comes with a kit", () => {
  const kit = { sampleRate: 44100, layers: [{ file: "layers/1-pad.wav" }, { file: "layers/2-bass.wav" }, { file: "layers/3-drums.wav" }], cues: [{ id: "victory", file: "cues/victory.wav" }] };
  beforeEach(() => {
    vi.stubGlobal("AudioContext", Context);
    vi.stubGlobal("fetch", vi.fn(async (address: string | URL) => ({ ok: !String(address).includes("gone"), status: 404, url: String(address), json: async () => kit, arrayBuffer: async () => new ArrayBuffer(8) })));
  });
  afterEach(() => vi.unstubAllGlobals());
  const levels = (music: MuseekaMusic) => (music as unknown as { layers: Array<{ fader: { gain: Dial } }> }).layers.map(({ fader }) => fader.gain.value);

  it("loads every sound from beside the kit, and starts all the layers at once", async () => {
    const music = await MuseekaMusic.load("https://game.example/audio/music.json");
    expect(vi.mocked(fetch).mock.calls.map(([address]) => String(address))).toContain("https://game.example/audio/layers/3-drums.wav");
    expect(Context.last.options).toEqual({ sampleRate: 44100 });
    music.play();
    music.play(); // twice changes nothing
    const { sources } = Context.last;
    expect(sources).toHaveLength(3);
    expect(sources.every(({ loop }) => loop)).toBe(true);
    expect(new Set(sources.map(({ start }) => start.mock.calls[0][0])).size).toBe(1);
    music.stop();
    expect(sources.every(({ stop }) => stop.mock.calls.length === 1)).toBe(true);
  });

  it("brings the layers in one after the other as the game grows intense", async () => {
    const music = await MuseekaMusic.load("https://game.example/music.json");
    const heard = [0, 0.25, 0.5, 1, 7].map((intensity) => (music.setIntensity(intensity), levels(music)));
    expect(heard).toEqual([[1, 0, 0], [1, 0.5, 0], [1, 1, 0], [1, 1, 1], [1, 1, 1]]);
  });

  it("plays its signals, and says when something is missing", async () => {
    const music = await MuseekaMusic.load("https://game.example/music.json");
    music.cue("victory");
    expect(Context.last.sources).toHaveLength(1);
    expect(() => music.cue("nothing" as never)).toThrow(/nothing/);
    await expect(MuseekaMusic.load("https://game.example/gone.json")).rejects.toThrow(/404/);
  });
});
