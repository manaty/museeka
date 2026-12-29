import type { AudioGenerator, Encounter, InstrumentId, IslandScene, MappingOutput, Path3D, SoundObject } from "../core/types";
import { computeEncounter, ENCOUNTER_STEP } from "../core/encounter";
import { fieldReach } from "../core/fields";
import { evaluateMapping } from "../core/mappings";
import { aboveGround, canSing, flightsOf, samplePathState } from "../core/path";
import { restingTrigger, stepTrigger } from "../core/trigger";
import { midiToNoteName, noteNameToMidi } from "../music/notes";

const SIM_DT = ENCOUNTER_STEP;

export type ProducedNote = {
  time: number;
  midi: number;
  noteName: string;
  velocity: number;
  duration: number;
  instrument: InstrumentId;
  sourceObjectId: string;
  kind: "note" | "chord" | "phrase" | "drone-on" | "drone-off" | "percussion";
  pitchSemitones: number;
};

export type SimulationResult = {
  pathId: string;
  duration: number;
  produced: ProducedNote[];
};

function mappedParams(object: SoundObject, encounter: Encounter): Partial<Record<MappingOutput, number>> {
  return Object.fromEntries(object.mappings.map((mapping) => [mapping.output, evaluateMapping(encounter, mapping)])) as Partial<Record<MappingOutput, number>>;
}

function transposeMidi(baseNote: string, semitones: number): number {
  const base = noteNameToMidi(baseNote);
  return base + Math.round(semitones);
}

function emitFromGenerator(
  generator: AudioGenerator,
  pitchSemitones: number,
  volume: number,
  brightness: number,
  triggerTime: number,
  objectId: string,
  produced: ProducedNote[]
) {
  const velocityScale = Math.max(0.05, volume * Math.max(0.1, brightness));

  if (generator.generator === "note") {
    const midi = transposeMidi(generator.baseNote, pitchSemitones);
    produced.push({
      time: triggerTime,
      midi,
      noteName: midiToNoteName(midi),
      velocity: generator.velocity * velocityScale,
      duration: generator.duration,
      instrument: generator.instrument,
      sourceObjectId: objectId,
      kind: "note",
      pitchSemitones
    });
    return;
  }

  if (generator.generator === "chord") {
    for (const note of generator.notes) {
      const midi = transposeMidi(note, pitchSemitones);
      produced.push({
        time: triggerTime,
        midi,
        noteName: midiToNoteName(midi),
        velocity: generator.velocity * velocityScale,
        duration: generator.duration,
        instrument: generator.instrument,
        sourceObjectId: objectId,
        kind: "chord",
        pitchSemitones
      });
    }
    return;
  }

  if (generator.generator === "phrase") {
    for (const phraseNote of generator.notes) {
      const midi = transposeMidi(phraseNote.note, pitchSemitones);
      produced.push({
        time: triggerTime + phraseNote.dt,
        midi,
        noteName: midiToNoteName(midi),
        velocity: (phraseNote.velocity ?? 0.7) * velocityScale,
        duration: phraseNote.duration,
        instrument: phraseNote.instrument ?? generator.instrument,
        sourceObjectId: objectId,
        kind: "phrase",
        pitchSemitones
      });
    }
    return;
  }

  if (generator.generator === "drone") {
    for (const note of generator.notes) {
      const midi = transposeMidi(note, pitchSemitones);
      produced.push({
        time: triggerTime,
        midi,
        noteName: midiToNoteName(midi),
        velocity: (generator.velocity ?? 0.5) * velocityScale,
        duration: 0,
        instrument: generator.instrument,
        sourceObjectId: objectId,
        kind: "drone-on",
        pitchSemitones
      });
    }
    return;
  }

  if (generator.generator === "percussion") {
    for (const hit of generator.pattern) {
      produced.push({
        time: triggerTime + hit.dt,
        midi: 0,
        noteName: "perc",
        velocity: hit.velocity * velocityScale,
        duration: 0.08,
        instrument: generator.instrument,
        sourceObjectId: objectId,
        kind: "percussion",
        pitchSemitones: 0
      });
    }
  }
}

function emitDroneOff(object: SoundObject, time: number, produced: ProducedNote[]) {
  if (object.audio.generator !== "drone") return;
  for (const note of object.audio.notes) {
    const midi = noteNameToMidi(note);
    produced.push({
      time,
      midi,
      noteName: midiToNoteName(midi),
      velocity: 0,
      duration: 0,
      instrument: object.audio.instrument,
      sourceObjectId: object.id,
      kind: "drone-off",
      pitchSemitones: 0
    });
  }
}

/** Flies `path` over the island, with all its fireflies, and writes down every note the objects sing. */
export function simulateParcours(path: Path3D, objects: SoundObject[], terrain: IslandScene["terrain"]): SimulationResult {
  const produced = flightsOf(path).flatMap((flight) => simulateFlight(flight, objects.filter((object) => canSing(flight, object)), terrain));
  produced.sort((a, b) => a.time - b.time || a.midi - b.midi);
  return { pathId: path.id, duration: path.duration, produced };
}

function simulateFlight(path: Path3D, objects: SoundObject[], terrain: IslandScene["terrain"]): ProducedNote[] {
  const listeners = objects.map((object) => ({ object, reach: fieldReach(object.field), state: restingTrigger(), near: false, sustained: false, sung: false }));
  const produced: ProducedNote[] = [];
  const totalSteps = Math.ceil(path.duration / SIM_DT) + 1;

  for (let step = 0; step <= totalSteps; step += 1) {
    const time = Math.min(path.duration, step * SIM_DT);
    const player = aboveGround(samplePathState(path, time, time - SIM_DT), terrain);
    const [x, y, z] = player.position;

    for (const listener of listeners) {
      const { object, reach, state } = listener;
      const [ox, oy, oz] = object.transform.position;
      const near = (ox - x) ** 2 + (oy - y) ** 2 + (oz - z) ** 2 <= reach * reach;
      // One look after leaving the field settles the trigger; then skip it.
      if (!near && !listener.near) continue;
      listener.near = near;

      const encounter = computeEncounter(player, object);
      const intensity = encounter.field.intensity;
      const sing = (least = 0) => {
        const params = mappedParams(object, encounter);
        const volume = Math.max(least, Math.min(1, params.volume ?? intensity));
        emitFromGenerator(object.audio, params.pitchSemitones ?? 0, volume, params.brightness ?? 0.85, time, object.id, produced);
      };

      if (object.trigger.mode === "continuous") {
        // A drone sounds once per flight, for as long as the firefly stays inside.
        if (intensity >= object.trigger.threshold && !listener.sung) {
          sing(0.3);
          listener.sung = listener.sustained = true;
        } else if (intensity < object.trigger.threshold * 0.5 && listener.sustained) {
          emitDroneOff(object, time, produced);
          listener.sustained = false;
        }
      } else if (stepTrigger(state, object.trigger, intensity, time)) {
        sing();
      }
    }

    if (time >= path.duration) break;
  }

  // Close any still-active drones at end of parcours
  for (const { object, sustained } of listeners) {
    if (sustained) emitDroneOff(object, path.duration, produced);
  }
  return produced;
}
