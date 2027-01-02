import { between, frameOf, memoryOf, nothingYet, RATE, remember, turnsFor, upTo, windowOf, type Heard } from "../../hearing/heard";
import { soundTrackOf, type Track } from "../../hearing/movie";
import { secondsOfMp3 } from "../../hearing/mp3";
import { afterFrames, type Understood } from "../../hearing/understood";
import type { Tape } from "./tape";
import type { Answer, Found, Task } from "./worker";
// Inside the page, not beside it: each new version of the site takes away the files of the one before, which someone may still have open.
import EarWorker from "./worker?worker&inline";

const SOUNDS = [".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".opus", ".flac", ".aif", ".aiff"];
const FILMS = [".mp4", ".m4v", ".mov", ".3gp", ".webm", ".mkv"];
/** What a song can be read from: notes that are written down, or a recording to be heard, with or without pictures. */
export const SONG_FILES = [".mid", ".midi", "audio/*", "video/*", ...SOUNDS, ...FILMS].join(",");

const endingOf = (name: string) => name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? "";
const isFilm = ({ name, type }: Pick<File, "name" | "type">) => type.startsWith("video/") || FILMS.includes(endingOf(name));

/** A recording, and not a MIDI file, which browsers count as a sound too. */
export function isSound({ name, type }: Pick<File, "name" | "type">): boolean {
  if (/^\.(midi?|kar)$/.test(endingOf(name)) || /midi?$/.test(type)) return false;
  return type.startsWith("audio/") || SOUNDS.includes(endingOf(name)) || isFilm({ name, type });
}

/** Longer sounds would not fit in the memory of a tablet. In seconds. */
export const LONGEST = 10 * 60;
/** Heavier files would not either. In millions of bytes. */
export const HEAVIEST = 500;
/** As many ears as the machine can lend without slowing the page down. */
const EARS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));

/** What there is to hear in a file, without the pictures of a film. Nothing if it is too heavy. */
export async function trackOf(file: File): Promise<(Track & { mp3?: boolean }) | null> {
  const track = isFilm(file) ? await soundTrackOf(file).catch(() => null) : null;
  if (track) return track;
  if (file.size > HEAVIEST * 1e6) return null;
  const counted = /\.mp3$/i.test(file.name) || /mpeg|mp3/.test(file.type) ? secondsOfMp3(new Uint8Array(await file.arrayBuffer())) : undefined;
  return { mp3: counted !== undefined, seconds: counted ?? (await announced(file)), sound: async () => file };
}

/** What the browser says of it. */
function announced(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    const player = new Audio();
    const tell = () => {
      resolve(Number.isFinite(player.duration) ? player.duration : undefined);
      URL.revokeObjectURL(player.src);
    };
    player.preload = "metadata";
    player.onloadedmetadata = player.onerror = tell;
    setTimeout(tell, 2000);
    player.src = URL.createObjectURL(file);
  });
}

/** Reads a sound file at the rate of the ear. Nothing leaves the device. */
export const soundOf = async (file: Blob): Promise<AudioBuffer> => new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());

/** A tape as something to play. */
export function bufferOf({ sound }: Tape): AudioBuffer {
  const buffer = new AudioBuffer({ length: sound.length, numberOfChannels: 1, sampleRate: RATE });
  buffer.copyToChannel(sound, 0);
  return buffer;
}

const powerOf = (sound: Float32Array) => {
  let sum = 0;
  for (let at = 0; at < sound.length; at++) sum += sound[at] ** 2;
  return sum;
};

/** The channels of a sound together: that is how the ear listens. When they cancel each other, the loudest one is enough. */
export function together(buffer: AudioBuffer): Float32Array<ArrayBuffer> {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  const sound = new Float32Array(buffer.length);
  for (const channel of channels) for (let at = 0; at < sound.length; at++) sound[at] += channel[at] / channels.length;
  const loudest = channels.reduce((a, b) => (powerOf(b) > powerOf(a) ? b : a));
  return powerOf(sound) < powerOf(loudest) / 100 ? loudest : sound;
}

/** Someone at work on a sound. Once dismissed, `done` never settles. */
export type Work<Result> = { done: Promise<Result>; dismiss: () => void };

/** Gives an ear something to do. */
const ask = <Result extends Answer>(ear: Worker, task: Task, moved: Transferable[]) =>
  new Promise<Result>((resolve, reject) => {
    ear.onmessage = ({ data }: MessageEvent<Answer>) => ("error" in data ? reject(new Error(data.error)) : resolve(data as Result));
    ear.onerror = ({ message }) => reject(new Error(message || "The ear could not start."));
    ear.postMessage(task, moved);
  });

/** Listens to a whole sound with several ears at once, as it comes in if it has to, and tells each time what was heard and where. */
export function listenTo(tape: Tape, onHeard: (turn: number, heard: Heard) => void): Work<Found> {
  const ears = Array.from({ length: tape.ended ? Math.max(1, Math.min(EARS, turnsFor(tape.length))) : EARS }, () => new EarWorker());
  const dismiss = () => ears.forEach((ear) => ear.terminate());

  async function listen(): Promise<Found> {
    // As long as nobody knows how long it will be, there is room for the longest one.
    const whole = nothingYet(tape.ended ? tape.length : LONGEST * RATE);
    let next = 0;
    await Promise.all(
      ears.map(async (ear) => {
        for (let turn = next++; await tape.holds(turn); turn = next++) {
          const window = windowOf(tape.sound, turn);
          const { heard } = await ask<{ heard: Heard }>(ear, { window }, [window.buffer]);
          remember(whole, turn, heard);
          onHeard(turn, heard);
        }
      })
    );
    const heard = upTo(whole, tape.length);
    return ask<Found>(ears[0], { heard }, memoryOf(heard));
  }

  return { done: listen().finally(dismiss), dismiss };
}

/** Makes sense again of what was heard between two moments, as if there had been nothing else. */
export function makeSense(heard: Heard, from: number, to: number): Work<Understood> {
  const ear = new EarWorker();
  const dismiss = () => ear.terminate();
  const part = between(heard, frameOf(from), frameOf(to));
  const done = ask<Found>(ear, { heard: part }, memoryOf(part)).then(({ understood }) => afterFrames(understood, frameOf(from)));
  return { done: done.finally(dismiss), dismiss };
}
