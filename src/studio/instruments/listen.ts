import { allowSound, AudioEngine } from "../../audio/AudioEngine";
import type { AudioGenerator, InstrumentId } from "../../core/types";

/** Plays music on pages that have no island. Loads only the instruments it is asked for. */
export function createListener() {
  let engine: AudioEngine | null = null;

  /** Fetches the sounds of some instruments, which can be done before a click. */
  async function load(instruments: InstrumentId[]): Promise<AudioEngine> {
    const ready = (engine ??= new AudioEngine({ instruments }));
    await Promise.all(instruments.map((instrument) => ready.prepareInstrument(instrument)));
    return ready;
  }

  /** Call this from a click: browsers allow no sound before one. */
  async function prepare(instruments: InstrumentId[]) {
    void allowSound();
    await (await load(instruments)).start();
  }

  /** `lateBy`: seconds since it should have sounded, when a song is played frame by frame. */
  const sound = (audio: AudioGenerator, lateBy = 0) => engine?.triggerPreview({ id: "listening", audio }, lateBy);

  return {
    load,
    prepare,
    sound,
    hush: (quiet: boolean) => engine?.hush(quiet),
    async play(audio: AudioGenerator) {
      await prepare([audio.instrument]);
      sound(audio);
    },
    dispose() {
      engine?.dispose();
      engine = null;
    }
  };
}

/** Notes that suit each voice, low instruments low and bright ones high. */
const REGISTER: Partial<Record<InstrumentId, string[]>> = {
  glass_bell: ["C5", "E5", "G5", "C6"],
  flute: ["G4", "B4", "D5", "G5"],
  violin: ["G4", "B4", "D5", "G5"],
  cello: ["C3", "G3", "C4", "E4"],
  crystal: ["G4", "B4", "D5", "G5"]
};

/** A few notes to judge an instrument by: a rising chord, a held one for the pads, three knocks for the wood. */
export function sampleOf(instrument: InstrumentId): AudioGenerator {
  if (instrument === "woodblock") return { generator: "percussion", instrument, pattern: [0, 0.22, 0.44].map((dt) => ({ dt, velocity: 0.9 })) };
  if (instrument === "warm_pad") return { generator: "chord", instrument, notes: ["A3", "C4", "E4"], duration: 2.4, velocity: 0.8 };
  if (instrument === "low_pad") return { generator: "chord", instrument, notes: ["F2", "C3"], duration: 2.4, velocity: 0.8 };
  const notes = REGISTER[instrument] ?? ["C4", "E4", "G4", "C5"];
  return { generator: "phrase", instrument, notes: notes.map((note, index) => ({ dt: index * 0.2, note, duration: index === notes.length - 1 ? 1.4 : 0.5, velocity: 0.8 })) };
}
