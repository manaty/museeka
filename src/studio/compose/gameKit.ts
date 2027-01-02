import { writeMidi } from "../../compose/files/midi";
import { writeWav } from "../../compose/files/wav";
import webPlayerTypes from "../../compose/files/web/museeka-music.d.ts?raw";
import webPlayer from "../../compose/files/web/museeka-music.js?raw";
import type { File } from "../../compose/files/zip";
import type { CueId } from "../../compose/game";
import { layersOf, type Part, type Piece } from "../../compose/piece";
import { recordingOf } from "../../compose/sound/instruments";
import { stepName } from "../../compose/theory";
import { locale } from "../../ui/i18n";
import { words } from "./words";

/** The two ears of a sound. */
export type Stereo = [Float32Array, Float32Array];
export type Takes = { rate: number; loop: Stereo; layers: Array<{ part: Part; sound: Stereo }>; cues: Array<{ id: CueId; sound: Stereo }> };

/** Loudest a sample may be: one decibel below the edge, which some players round over. */
const TOP = 0.89;

export const peakOf = (sounds: Stereo[]) =>
  sounds.flat().reduce((top, ear) => ear.reduce((peak, value) => Math.max(peak, Math.abs(value)), top), 0);
/** What brings the loudest of some sounds to the top. */
export const gainFor = (sounds: Stereo[]) => TOP / (peakOf(sounds) || TOP);

const mixed = (sounds: Stereo[]): Stereo => {
  const ears = [0, 1].map((ear) => new Float32Array(sounds[0]?.[ear].length ?? 0));
  for (const sound of sounds) ears.forEach((sum, ear) => sound[ear].forEach((value, frame) => (sum[frame] += value)));
  return ears as Stereo;
};

/** Lets go of the silence once the last echo has faded. */
export function untilSilence([left, right]: Stereo, rate: number): Stereo {
  let end = left.length;
  while (end > 0 && Math.abs(left[end - 1]) < 5e-4 && Math.abs(right[end - 1]) < 5e-4) end--;
  end = Math.min(left.length, end + Math.round(rate / 10));
  return [left.subarray(0, end), right.subarray(0, end)];
}

/** A name that any file system and any game engine takes. */
export const fileName = ({ name }: Piece) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "museeka";

/** Lines a game owes to the people who recorded the instruments. */
export const creditsOf = (piece: Piece) => {
  const recordings = new Set(layersOf(piece).flatMap(({ voice }) => recordingOf(voice) ?? []));
  const credits = words.takeaway.credits(piece.name || words.start.untitled, [...recordings].map((id) => words.takeaway.recordings[id]));
  if (!piece.tide.some((block) => block.choir?.engine === "neural")) return credits;
  return credits + "\nMuseeka · Piper fr_FR-siwis-medium (rhasspy) → Museeka acoustic model\n" +
    "SIWIS · Yamagishi, Honnet, Garner & Lazaridis, University of Edinburgh (2017)\n" +
    "https://doi.org/10.7488/ds/1705 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n";
};

/** Everything a game needs to play a piece and follow the player's adventure with it. */
export function kitOf(piece: Piece, { rate, loop, layers, cues }: Takes): File[] {
  const text = (value: string) => new TextEncoder().encode(value);
  // One gain for all: the layers add up to the mix, and the cues keep their place in it.
  const gain = gainFor([loop, mixed(layers.map(({ sound }) => sound)), ...cues.map(({ sound }) => sound)]);
  const wav = (sound: Stereo, loops: boolean) => writeWav(sound, rate, { loop: loops, gain });
  const seconds = (sound?: Stereo) => Math.round(((sound?.[0].length ?? 0) / rate) * 1000) / 1000;
  const stems = layers.map(({ part, sound }, index) => ({ ...part, sound, file: `layers/${index + 1}-${part.id}.wav` }));
  const signals = cues.map(({ id, sound }) => ({ id, sound: untilSilence(sound, rate), file: `cues/${id}.wav` }));
  const music = {
    name: piece.name,
    key: `${stepName(piece, 0, "en")} ${piece.mode}`,
    tempo: Math.round(piece.tempo),
    meter: piece.meter,
    sampleRate: rate,
    loop: { file: "loop.wav", seconds: seconds(loop) },
    layers: stems.map(({ id, voice, file, sound }) => ({ id, voice, file, seconds: seconds(sound) })),
    cues: signals.map(({ id, file, sound }) => ({ id, file, seconds: seconds(sound) }))
  };
  const folder = fileName(piece);
  const files: Array<[string, Uint8Array<ArrayBuffer>]> = [
    [words.takeaway.leafletName, text(words.takeaway.leaflet({ name: piece.name || words.start.untitled, key: stepName(piece, 0, locale), mode: piece.mode, tempo: music.tempo, meter: piece.meter, layers: stems.map(({ id, file }) => ({ id, file })) }))],
    ["CREDITS.txt", text(creditsOf(piece))],
    ["music.json", text(`${JSON.stringify(music, null, 2)}\n`)],
    ["loop.wav", wav(loop, true)],
    ...stems.map(({ file, sound }): [string, Uint8Array<ArrayBuffer>] => [file, wav(sound, true)]),
    ...signals.map(({ file, sound }): [string, Uint8Array<ArrayBuffer>] => [file, wav(sound, false)]),
    ["music.mid", writeMidi(piece)],
    ["piece.json", text(JSON.stringify(piece))],
    ["museeka-music.js", text(webPlayer)],
    ["museeka-music.d.ts", text(webPlayerTypes)]
  ];
  return files.map(([name, bytes]) => ({ name: `${folder}/${name}`, bytes }));
}
