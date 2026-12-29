import type { AudioGenerator, InstrumentId, Mapping, SoundField, SoundObject, SoundObjectVisual, Trigger } from "../core/types";
import { triggerRadii } from "../core/trigger";
import { noteNameToMidi } from "../music/notes";
import type { Stone } from "./landscape";
import type { Sound } from "./stops";
import type { StoneShape } from "./weaver";

const NOTE_MODEL: Record<InstrumentId, SoundObjectVisual["model"]> = {
  glass_bell: "flower",
  warm_pad: "statue",
  flute: "bird",
  woodblock: "rock",
  low_pad: "crystal",
  pluck: "tree",
  crystal: "crystal",
  piano: "statue",
  violin: "bird",
  cello: "tree"
};

const NOTE_COLOR: Record<InstrumentId, string> = {
  glass_bell: "#ffd770",
  warm_pad: "#a4b0ff",
  flute: "#9be9ff",
  woodblock: "#f6c98f",
  low_pad: "#b89dff",
  pluck: "#8ff0d2",
  crystal: "#d2d7ff",
  piano: "#ecd9b5",
  violin: "#ff9a5a",
  cello: "#c97746"
};

export type Look = { model: SoundObjectVisual["model"]; color: string; scale: number };
/** Chosen looks for single-note stones, by instrument. Gates and crystals keep theirs: the shape says what they do. */
export type NoteLooks = Partial<Record<InstrumentId, Pick<Look, "model" | "color">>>;

/** How single notes of an instrument look when nobody chose otherwise. */
export const usualLook = (instrument: InstrumentId) => ({ model: NOTE_MODEL[instrument], color: NOTE_COLOR[instrument] });

const GROUP_LOOK: Record<"chord" | "phrase" | "drone" | "percussion", Look> = {
  chord: { model: "arch", color: "#a4b0ff", scale: 1.05 },
  phrase: { model: "crystal", color: "#9be9ff", scale: 1.05 },
  drone: { model: "temple", color: "#7e6bff", scale: 0.8 },
  percussion: { model: "rock", color: "#ff9d8d", scale: 1.05 }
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

function noteLook({ instrument, baseNote }: Extract<AudioGenerator, { generator: "note" }>, register: (midi: number) => number, chosen?: NoteLooks[InstrumentId]): Look {
  const { model, color } = chosen ?? usualLook(instrument);
  return { model, color: tint(color, register(noteNameToMidi(baseNote))), scale: 1 };
}

/** `register` runs from -1 for the lowest octave on the island to +1 for the highest. */
export function buildStone(stone: Stone, id: string, register: (midi: number) => number, looks: NoteLooks = {}): SoundObject {
  const { sound } = stone.stop;
  const { audio, kind } = sound;
  const { field, trigger } = touchOf(sound);
  const look: Look = audio.generator === "note" ? noteLook(audio, register, looks[audio.instrument]) : GROUP_LOOK[kind === "note" ? "chord" : kind];
  const degrees = (stone.heading * 180) / Math.PI;
  // Figures watch the firefly arrive; gates open onto its flight.
  const facing = audio.generator === "note" ? degrees + 180 : degrees;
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
    const names =
      audio.generator === "note" ? [audio.baseNote] : audio.generator === "percussion" ? [audio.instrument] : audio.generator === "phrase" ? audio.notes.map(({ note }) => note) : audio.notes;
    const label = `${kind}_${names.slice(0, 8).join("-")}${audio.instrument === "piano" || kind === "percussion" ? "" : `_${audio.instrument}`}`;
    const count = (used.get(label) ?? 0) + 1;
    used.set(label, count);
    return count === 1 ? label : `${label}_${count}`;
  };
}
