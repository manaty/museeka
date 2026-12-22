import { writable } from "svelte/store";
import { writeMidi } from "../../compose/files/midi";
import { writeWav } from "../../compose/files/wav";
import { zip } from "../../compose/files/zip";
import { CUES, cueOf, layered, withEnd } from "../../compose/game";
import { perform, type Performance } from "../../compose/perform";
import { layersOf, type Piece } from "../../compose/piece";
import { stepSeconds } from "../../compose/rhythm";
import { RATE, render } from "../../compose/sound/render";
import { download } from "../storage";
import { fileName, gainFor, kitOf, untilSilence, type Stereo } from "./gameKit";

/** What can be taken away from the Studio. */
export type Takeaway = "kit" | "loop" | "song" | "midi" | "file";

/** What is being prepared. It goes on while the visitor looks at something else. */
export const packing = writable<{ what: Takeaway; share: number } | null>(null);

type Take = { piece: Piece; performance: Performance; loop?: boolean };

const stereo = (buffer: AudioBuffer): Stereo => [buffer.getChannelData(0), buffer.getChannelData(1)];
const secondsOf = ({ piece, performance }: Take) => performance.length * stepSeconds(piece.meter, piece.tempo);

/** Renders takes side by side, without asking everything of the machine. */
async function renderAll(takes: Take[], onProgress: (share: number) => void): Promise<Stereo[]> {
  const total = takes.reduce((sum, take) => sum + secondsOf(take), 0);
  const shares = takes.map(() => 0);
  const sounds: Stereo[] = [];
  const queue = takes.entries();
  const hand = async () => {
    for (const [index, take] of queue) {
      const report = (share: number) => {
        shares[index] = share * secondsOf(take);
        onProgress(shares.reduce((sum, done) => sum + done, 0) / total);
      };
      try {
        sounds[index] = stereo(await render(take.piece, take.performance, { loop: take.loop, onProgress: report }));
      } catch (error) {
        while (!queue.next().done); // the others need not go on
        throw error;
      }
      report(1);
    }
  };
  const hands = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  await Promise.all(Array.from({ length: hands }, hand));
  return sounds;
}

async function kit(piece: Piece, onProgress: (share: number) => void): Promise<Blob> {
  const open = layered(piece);
  const { sounds, length } = perform(open);
  // A part whose ring is empty would be a silent file.
  const parts = layersOf(piece).filter(({ id }) => sounds.some(({ part }) => part === id));
  const [loop, ...rest] = await renderAll(
    [
      { piece, performance: perform(piece), loop: true },
      ...parts.map(({ id }) => ({ piece: open, performance: { sounds: sounds.filter(({ part }) => part === id), length }, loop: true })),
      ...CUES.map((id) => cueOf(piece, id))
    ],
    onProgress
  );
  const files = kitOf(piece, {
    rate: RATE,
    loop,
    layers: parts.map((part, index) => ({ part, sound: rest[index] })),
    cues: CUES.map((id, index) => ({ id, sound: rest[parts.length + index] }))
  });
  return new Blob(zip(files), { type: "application/zip" });
}

async function wav(take: Take, onProgress: (share: number) => void): Promise<Blob> {
  const [whole] = await renderAll([take], onProgress);
  const sound = take.loop ? whole : untilSilence(whole, RATE);
  return new Blob([writeWav(sound, RATE, { loop: take.loop, gain: gainFor([sound]) })], { type: "audio/wav" });
}

const MAKERS: Record<Takeaway, { ending: string; make: (piece: Piece, onProgress: (share: number) => void) => Blob | Promise<Blob> }> = {
  kit: { ending: "-kit.zip", make: kit },
  loop: { ending: "-loop.wav", make: (piece, onProgress) => wav({ piece, performance: perform(piece), loop: true }, onProgress) },
  song: { ending: ".wav", make: (piece, onProgress) => wav({ piece, performance: withEnd(piece) }, onProgress) },
  midi: { ending: ".mid", make: (piece) => new Blob([writeMidi(piece)], { type: "audio/midi" }) },
  file: { ending: ".piece.json", make: (piece) => new Blob([JSON.stringify(piece)], { type: "application/json" }) }
};

/** Prepares a file and hands it to the browser. */
export async function takeAway(what: Takeaway, piece: Piece): Promise<void> {
  const { ending, make } = MAKERS[what];
  let over = false;
  // After a failure, some renders may still be on their way.
  const report = (share: number) => over || packing.set({ what, share });
  report(0);
  try {
    download(`${fileName(piece)}${ending}`, await make(piece, report));
  } finally {
    over = true;
    packing.set(null);
  }
}
