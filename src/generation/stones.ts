import type { AudioGenerator, InstrumentId, Mapping, MusicEventKind, SoundField, SoundObject, SoundObjectVisual, Trigger } from "../core/types";
import { triggerRadii } from "../core/trigger";
import { noteNameToMidi } from "../music/notes";
import type { Stone } from "./landscape";
import type { Sound } from "./stops";
import type { StoneShape } from "./weaver";

export type Look = { model: SoundObjectVisual["model"]; color: string; scale: number };
/** Chosen looks, by instrument, in place of the usual ones. */
export type NoteLooks = Partial<Record<InstrumentId, Pick<Look, "model" | "color">>>;

/**
 * No two alike, in shape or in colour, and none like the trees, flowers and
 * rocks around: with several instruments, that is how one tells who plays.
 */
const USUAL_LOOKS: Record<InstrumentId, Pick<Look, "model" | "color">> = {
  piano: { model: "statue", color: "#ecd9b5" },
  glass_bell: { model: "bellflower", color: "#ffd23f" },
  flute: { model: "bird", color: "#5fe3ff" },
  violin: { model: "fern", color: "#ff9038" },
  cello: { model: "amphora", color: "#e0483f" },
  pluck: { model: "harp", color: "#6fe895" },
  crystal: { model: "crystal", color: "#e4ebff" },
  warm_pad: { model: "shell", color: "#6c98ff" },
  low_pad: { model: "mushroom", color: "#c078ff" },
  woodblock: { model: "drum", color: "#ff8fc6" }
};

/** How the notes of an instrument look when nobody chose otherwise. */
export const usualLook = (instrument: InstrumentId) => USUAL_LOOKS[instrument];

/** Where a single firefly makes everything sing, chords and runs have a shape of their own. */
const SOLO_LOOKS: Partial<Record<MusicEventKind, Look>> = {
  chord: { model: "arch", color: "#a4b0ff", scale: 1.05 },
  phrase: { model: "crystal", color: "#9be9ff", scale: 1.05 },
  drone: { model: "temple", color: "#7e6bff", scale: 0.8 }
};

type Touch = { field: SoundField; trigger: Trigger };

// Intensity falls in a straight line from the centre, so it starts dropping the
// very instant the firefly moves on: that is what makes a stone sound on time.
const linear = { distance: { type: "linear" as const } };

const NOTE_TOUCH: Touch = {
  field: { shape: "ellipsoid", params: { radius: [3, 2.4, 3] }, falloff: linear },
  trigger: { mode: "peak", threshold: 0.42, cooldown: 0.25, retrigger: true }
};
const CHORD_TOUCH: Touch = {
  field: { shape: "sphere", params: { radius: 3 }, falloff: linear },
  trigger: { mode: "peak", threshold: 0.45, cooldown: 0.4, retrigger: true }
};
const PHRASE_TOUCH: Touch = {
  field: { shape: "ellipsoid", params: { radius: [3.4, 3, 3.4] }, falloff: linear },
  trigger: { mode: "peak", threshold: 0.45, cooldown: 0.4, retrigger: true }
};

function touchOf(sound: Sound): Touch {
  if (sound.kind === "note") return NOTE_TOUCH;
  return sound.kind === "phrase" ? PHRASE_TOUCH : CHORD_TOUCH;
}

/** Passing this much further out than the trigger needs is still treated as a touch. */
const SAFETY = 1.2;

/** How close a flight has to come to make an object sing, sideways and up. */
export function touchRadii({ field, trigger }: Touch): [number, number] {
  const [across, up] = field.shape === "ellipsoid" ? field.params.radius : field.shape === "sphere" ? [field.params.radius, field.params.radius] : [0, 0];
  const { sings } = triggerRadii(field, trigger);
  return [across * sings * SAFETY, up * sings * SAFETY];
}

export function shapeOf(sound: Sound): StoneShape {
  const touch = touchOf(sound);
  const [across, up] = touchRadii(touch);
  return { across, up, cooldown: touch.trigger.cooldown };
}

const LOUDNESS: Mapping = { input: "field.intensity", output: "volume", curve: { type: "smoothstep" }, range: [0, 1] };

/** Mixes with black (-1) to white (+1), so higher notes look lighter. */
function tint(hex: string, amount: number): string {
  const target = amount >= 0 ? 255 : 0;
  const share = Math.min(1, Math.abs(amount)) * 0.55;
  const channels = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
  return `#${channels.map((value) => Math.round(value + (target - value) * share).toString(16).padStart(2, "0")).join("")}`;
}

/** Names of the notes something plays; none for a drum. */
export function namesOf(audio: AudioGenerator): string[] {
  if (audio.generator === "percussion") return [];
  return audio.generator === "note" ? [audio.baseNote] : audio.generator === "phrase" ? audio.notes.map(({ note }) => note) : audio.notes;
}

/** What plays several notes is this much larger than what plays one. */
const SEVERAL_NOTES = 1.2;

function instrumentLook(audio: AudioGenerator, height: number, chosen?: NoteLooks[InstrumentId]): Look {
  const { model, color } = chosen ?? usualLook(audio.instrument);
  return { model, color: tint(color, height), scale: namesOf(audio).length > 1 ? SEVERAL_NOTES : 1 };
}

/**
 * `register` runs from -1 for the lowest octave to +1 for the highest. Where each
 * firefly has its own stones, all those of an instrument look alike, whatever they play.
 */
export function buildStone(stone: Stone, id: string, register: (midi: number) => number, looks: NoteLooks = {}): SoundObject {
  const { sound } = stone.stop;
  const { audio, kind } = sound;
  const { field, trigger } = touchOf(sound);
  const gate = stone.singsFor ? undefined : SOLO_LOOKS[kind];
  const heights = namesOf(audio).map((name) => register(noteNameToMidi(name)));
  const height = heights.reduce((sum, value) => sum + value, 0) / Math.max(1, heights.length);
  // Among several, the colour tells the instrument first.
  const look = gate ?? instrumentLook(audio, stone.singsFor ? height / 2 : height, looks[audio.instrument]);
  const degrees = (stone.heading * 180) / Math.PI;
  // Figures watch the firefly arrive; gates open onto its flight.
  const facing = gate ? degrees : degrees + 180;
  return {
    id,
    kind: `${kind}_stone`,
    transform: {
      position: [stone.x, stone.y, stone.z].map((value) => Math.round(value * 1000) / 1000) as [number, number, number],
      rotation: [0, Math.round((((facing % 360) + 360) % 360) * 10) / 10, 0],
      scale: [look.scale, look.scale, look.scale]
    },
    field,
    trigger,
    audio,
    mappings: [LOUDNESS, { input: "encounter.approachSpeed", output: "brightness", curve: { type: "exponential", k: 1.4 }, range: [audio.generator === "note" ? 0.3 : 0.25, 1] }],
    visual: { model: look.model, color: look.color, activeGlow: true },
    ...(stone.singsFor && { singsFor: stone.singsFor })
  };
}

/** Readable and stable: "note_E4", "chord_D3-F#4_2". */
export function stoneIds(): (sound: Sound) => string {
  const used = new Map<string, number>();
  return ({ kind, audio }) => {
    const names = audio.generator === "percussion" ? [audio.instrument] : namesOf(audio);
    const label = `${kind}_${names.slice(0, 8).join("-")}${audio.instrument === "piano" || kind === "percussion" ? "" : `_${audio.instrument}`}`;
    const count = (used.get(label) ?? 0) + 1;
    used.set(label, count);
    return count === 1 ? label : `${label}_${count}`;
  };
}
