import { nothingYet, RATE, remember, turnsFor, windowOf, type Heard } from "../../hearing/heard";
import type { Understood } from "../../hearing/listen";
import { secondsOfMp3 } from "../../hearing/mp3";
import type { Answer, Task } from "./worker";
// Inside the page, not beside it: each new version of the site takes away the files of the one before, which someone may still have open.
import EarWorker from "./worker?worker&inline";

const SOUNDS = [".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".opus", ".flac", ".aif", ".aiff", ".webm", ".mp4"];
/** What a song can be read from: notes that are written down, or a recording to be heard. */
export const SONG_FILES = [".mid", ".midi", "audio/*", ...SOUNDS].join(",");

/** A recording, and not a MIDI file, which browsers count as a sound too. */
export function isSound({ name, type }: Pick<File, "name" | "type">): boolean {
  const ending = name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? "";
  if (/^\.(midi?|kar)$/.test(ending) || /midi?$/.test(type)) return false;
  return type.startsWith("audio/") || SOUNDS.includes(ending);
}

/** Longer sounds would not fit in the memory of a tablet. In seconds. */
export const LONGEST = 10 * 60;
/** As many ears as the machine can lend without slowing the page down. */
const EARS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));

/** How long a sound file lasts, before it is turned into sound; nothing if nobody can tell. */
export async function lengthOf(file: File): Promise<number | undefined> {
  const counted = /\.mp3$/i.test(file.name) || /mpeg|mp3/.test(file.type) ? secondsOfMp3(new Uint8Array(await file.arrayBuffer())) : undefined;
  return counted ?? announced(file);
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

const powerOf = (sound: Float32Array) => {
  let sum = 0;
  for (let at = 0; at < sound.length; at++) sum += sound[at] ** 2;
  return sum;
};

/** The channels of a sound together: that is how the ear listens. When they cancel each other, the loudest one is enough. */
export function together(buffer: AudioBuffer): Float32Array {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  const sound = new Float32Array(buffer.length);
  for (const channel of channels) for (let at = 0; at < sound.length; at++) sound[at] += channel[at] / channels.length;
  const loudest = channels.reduce((a, b) => (powerOf(b) > powerOf(a) ? b : a));
  return powerOf(sound) < powerOf(loudest) / 100 ? loudest : sound;
}

/** Someone who listens. Once dismissed, `done` never settles. */
export type Listening = { done: Promise<Understood>; dismiss: () => void };

/** Listens to a whole sound with several ears at once, and tells each time what was heard and where. */
export function listenTo(sound: Float32Array, onHeard: (turn: number, heard: Heard) => void): Listening {
  const turns = turnsFor(sound.length);
  const workers = Array.from({ length: Math.max(1, Math.min(EARS, turns)) }, () => new EarWorker());
  const dismiss = () => workers.forEach((worker) => worker.terminate());

  const ask = (worker: Worker, task: Task, moved: Transferable[]) =>
    new Promise<Answer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Answer>) => ("error" in data ? reject(new Error(data.error)) : resolve(data));
      worker.onerror = ({ message }) => reject(new Error(message || "The ear could not start."));
      worker.postMessage(task, moved);
    });

  async function listen(): Promise<Understood> {
    const whole = nothingYet(sound.length);
    let next = 0;
    await Promise.all(
      workers.map(async (worker) => {
        while (next < turns) {
          const turn = next++;
          const window = windowOf(sound, turn);
          const answer = await ask(worker, { window }, [window.buffer]);
          if (!("heard" in answer)) continue;
          remember(whole, turn, answer.heard);
          onHeard(turn, answer.heard);
        }
      })
    );
    const answer = await ask(workers[0], { heard: whole }, [whole.held.buffer, whole.starts.buffer, whole.levels.buffer]);
    return (answer as { understood: Understood }).understood;
  }

  return { done: listen().finally(dismiss), dismiss };
}
