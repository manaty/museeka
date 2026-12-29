import * as Tone from "tone";
import type { AudioGenerator, Encounter, InstrumentId, MappingOutput, SoundObject } from "../core/types";
import { evaluateMapping } from "../core/mappings";
import { FREE_GUARD, PATH_GUARD, restingTrigger, stepTrigger, type TriggerState } from "../core/trigger";
import { velocityToGain } from "../music/velocity";
import bassAs1 from "tonejs-instrument-bass-electric-mp3/As1.mp3?url";
import bassCs2 from "tonejs-instrument-bass-electric-mp3/Cs2.mp3?url";
import bassE2 from "tonejs-instrument-bass-electric-mp3/E2.mp3?url";
import bassG2 from "tonejs-instrument-bass-electric-mp3/G2.mp3?url";
import fluteA4 from "tonejs-instrument-flute-mp3/A4.mp3?url";
import fluteA5 from "tonejs-instrument-flute-mp3/A5.mp3?url";
import fluteC4 from "tonejs-instrument-flute-mp3/C4.mp3?url";
import fluteC5 from "tonejs-instrument-flute-mp3/C5.mp3?url";
import fluteC6 from "tonejs-instrument-flute-mp3/C6.mp3?url";
import fluteE4 from "tonejs-instrument-flute-mp3/E4.mp3?url";
import fluteE5 from "tonejs-instrument-flute-mp3/E5.mp3?url";
import fluteE6 from "tonejs-instrument-flute-mp3/E6.mp3?url";
import harpA2 from "tonejs-instrument-harp-mp3/A2.mp3?url";
import harpA4 from "tonejs-instrument-harp-mp3/A4.mp3?url";
import harpB3 from "tonejs-instrument-harp-mp3/B3.mp3?url";
import harpC3 from "tonejs-instrument-harp-mp3/C3.mp3?url";
import harpC5 from "tonejs-instrument-harp-mp3/C5.mp3?url";
import harpD4 from "tonejs-instrument-harp-mp3/D4.mp3?url";
import harpE3 from "tonejs-instrument-harp-mp3/E3.mp3?url";
import harpE5 from "tonejs-instrument-harp-mp3/E5.mp3?url";
import harpG3 from "tonejs-instrument-harp-mp3/G3.mp3?url";
import harpG5 from "tonejs-instrument-harp-mp3/G5.mp3?url";
import pianoC2 from "tonejs-instrument-piano-mp3/C2.mp3?url";
import pianoC3 from "tonejs-instrument-piano-mp3/C3.mp3?url";
import pianoC4 from "tonejs-instrument-piano-mp3/C4.mp3?url";
import pianoC5 from "tonejs-instrument-piano-mp3/C5.mp3?url";
import pianoE3 from "tonejs-instrument-piano-mp3/E3.mp3?url";
import pianoE4 from "tonejs-instrument-piano-mp3/E4.mp3?url";
import pianoG2 from "tonejs-instrument-piano-mp3/G2.mp3?url";
import pianoG3 from "tonejs-instrument-piano-mp3/G3.mp3?url";
import pianoG4 from "tonejs-instrument-piano-mp3/G4.mp3?url";
import xylophoneC5 from "tonejs-instrument-xylophone-mp3/C5.mp3?url";
import xylophoneC6 from "tonejs-instrument-xylophone-mp3/C6.mp3?url";
import xylophoneG4 from "tonejs-instrument-xylophone-mp3/G4.mp3?url";
import xylophoneG5 from "tonejs-instrument-xylophone-mp3/G5.mp3?url";
import pianoF2 from "tonejs-instrument-piano-mp3/F2.mp3?url";
import pianoA2 from "tonejs-instrument-piano-mp3/A2.mp3?url";
import pianoE2 from "tonejs-instrument-piano-mp3/E2.mp3?url";
import pianoC6 from "tonejs-instrument-piano-mp3/C6.mp3?url";
import violinG3 from "tonejs-instrument-violin-mp3/G3.mp3?url";
import violinC4 from "tonejs-instrument-violin-mp3/C4.mp3?url";
import violinG4 from "tonejs-instrument-violin-mp3/G4.mp3?url";
import violinA4 from "tonejs-instrument-violin-mp3/A4.mp3?url";
import violinC5 from "tonejs-instrument-violin-mp3/C5.mp3?url";
import violinE5 from "tonejs-instrument-violin-mp3/E5.mp3?url";
import violinG5 from "tonejs-instrument-violin-mp3/G5.mp3?url";
import violinA5 from "tonejs-instrument-violin-mp3/A5.mp3?url";
import violinC6 from "tonejs-instrument-violin-mp3/C6.mp3?url";
import violinE6 from "tonejs-instrument-violin-mp3/E6.mp3?url";
import celloC2 from "tonejs-instrument-cello-mp3/C2.mp3?url";
import celloE2 from "tonejs-instrument-cello-mp3/E2.mp3?url";
import celloA2 from "tonejs-instrument-cello-mp3/A2.mp3?url";
import celloC3 from "tonejs-instrument-cello-mp3/C3.mp3?url";
import celloE3 from "tonejs-instrument-cello-mp3/E3.mp3?url";
import celloA3 from "tonejs-instrument-cello-mp3/A3.mp3?url";
import celloC4 from "tonejs-instrument-cello-mp3/C4.mp3?url";
import celloE4 from "tonejs-instrument-cello-mp3/E4.mp3?url";
import celloA4 from "tonejs-instrument-cello-mp3/A4.mp3?url";
import celloC5 from "tonejs-instrument-cello-mp3/C5.mp3?url";

type ContinuousVoice = {
  synth: MuseekaInstrument;
  notes: string[];
  activeNotes: string[];
  active: boolean;
  everTriggered: boolean;
};

type MappedParams = Partial<Record<MappingOutput, number>>;

/** Notes struck together, `dt` seconds after their object began to sing. */
type Strike = { dt: number; instrument: InstrumentId; notes: string[]; duration: number; velocity: number; volume: number };

export type AudioDebugAnalysis = {
  rms: number;
  peak: number;
  zeroCrossingRate: number;
  frames: number;
  samples: number;
  activeContinuousVoices: number;
};

export type AudioDebugRecording = {
  blob: Blob;
  analysis: AudioDebugAnalysis;
};

type AnalysisAccumulator = {
  squareSum: number;
  peak: number;
  zeroCrossings: number;
  samples: number;
  frames: number;
};

type MuseekaInstrument = Tone.PolySynth | Tone.Sampler;

export type SampleLoadProgress = {
  loaded: number;
  total: number;
  percent: number;
  ready: boolean;
};

/** A note that really sounded, and the object on the island that sang it. */
export type NoteEvent = {
  objectId: string;
  notes: string[];
};

export type AudioEngineOptions = {
  /** Instruments to preload. Defaults to the whole library (Studio). */
  instruments?: InstrumentId[];
};

/**
 * Seconds between a trigger and its sound. Tone waits 100 ms by default, long
 * enough to hear a stone after it lights up. This still covers one frame, which
 * lets notes found mid-frame keep their exact spacing.
 */
const LOOK_AHEAD = 0.025;
/**
 * Seconds of music handed to Tone in advance, so that a slow frame does not
 * disturb it. The rest of a phrase waits here, where a pause or a jump stops it.
 */
const AHEAD = 0.2;
/** The clock of the sound trembles by some milliseconds against that of the pictures; further apart than this, one of them has jumped. */
const TREMBLE = 0.05;

const ALL_INSTRUMENTS: InstrumentId[] = ["glass_bell", "warm_pad", "flute", "woodblock", "low_pad", "pluck", "crystal", "piano", "violin", "cello"];

function toneDuration(seconds: number): string | number {
  return Math.max(0.05, seconds);
}

function transposeNote(note: string, semitones = 0): string {
  if (Math.abs(semitones) < 0.01) {
    return note;
  }

  return Tone.Frequency(note).transpose(Math.round(semitones)).toNote();
}

/** Everything an object plays when it sings. */
function strikesOf(generator: AudioGenerator, params: MappedParams): Strike[] {
  const { instrument } = generator;
  const volume = Math.max(0, Math.min(1, params.volume ?? 0.85));
  const scale = volume * Math.max(0.1, params.brightness ?? 0.85);
  const strike = (dt: number, notes: string[], duration: number, velocity: number, by = instrument): Strike => ({ dt, instrument: by, notes, duration, velocity: velocityToGain(velocity) * scale, volume });
  const pitched = (note: string) => transposeNote(note, params.pitchSemitones ?? 0);
  switch (generator.generator) {
    case "note":
      return [strike(0, [pitched(generator.baseNote)], generator.duration, generator.velocity)];
    case "chord":
      return [strike(0, generator.notes.map(pitched), generator.duration, generator.velocity)];
    case "drone":
      return [strike(0, generator.notes.map(pitched), 2, generator.velocity ?? 0.5)];
    case "phrase":
      return generator.notes.map(({ dt, note, duration, velocity, instrument: by }) => strike(dt, [pitched(note)], duration, velocity ?? 0.7, by));
    case "percussion":
      return generator.pattern.map(({ dt, velocity }) => strike(dt, ["C5"], 0.08, velocity));
  }
}

function createSampleMap(instrument: InstrumentId): Record<string, string> | null {
  switch (instrument) {
    case "glass_bell":
      return {
        G4: xylophoneG4,
        C5: xylophoneC5,
        G5: xylophoneG5,
        C6: xylophoneC6
      };
    case "crystal":
    case "pluck":
      return {
        A2: harpA2,
        C3: harpC3,
        E3: harpE3,
        G3: harpG3,
        B3: harpB3,
        D4: harpD4,
        A4: harpA4,
        C5: harpC5,
        E5: harpE5,
        G5: harpG5
      };
    case "warm_pad":
      return {
        C2: pianoC2,
        G2: pianoG2,
        C3: pianoC3,
        E3: pianoE3,
        G3: pianoG3,
        C4: pianoC4,
        E4: pianoE4,
        G4: pianoG4,
        C5: pianoC5
      };
    case "flute":
      return {
        C4: fluteC4,
        E4: fluteE4,
        A4: fluteA4,
        C5: fluteC5,
        E5: fluteE5,
        A5: fluteA5,
        C6: fluteC6,
        E6: fluteE6
      };
    case "low_pad":
      return {
        "A#1": bassAs1,
        "C#2": bassCs2,
        E2: bassE2,
        G2: bassG2
      };
    case "woodblock":
      return {
        G4: xylophoneG4,
        C5: xylophoneC5,
        G5: xylophoneG5
      };
    case "piano":
      return {
        E2: pianoE2,
        F2: pianoF2,
        A2: pianoA2,
        C2: pianoC2,
        G2: pianoG2,
        C3: pianoC3,
        E3: pianoE3,
        G3: pianoG3,
        C4: pianoC4,
        E4: pianoE4,
        G4: pianoG4,
        C5: pianoC5,
        C6: pianoC6
      };
    case "violin":
      return {
        G3: violinG3,
        C4: violinC4,
        G4: violinG4,
        A4: violinA4,
        C5: violinC5,
        E5: violinE5,
        G5: violinG5,
        A5: violinA5,
        C6: violinC6,
        E6: violinE6
      };
    case "cello":
      return {
        C2: celloC2,
        E2: celloE2,
        A2: celloA2,
        C3: celloC3,
        E3: celloE3,
        A3: celloA3,
        C4: celloC4,
        E4: celloE4,
        A4: celloA4,
        C5: celloC5
      };
    default:
      return null;
  }
}

function createInstrument(instrument: InstrumentId, output: Tone.Gain, onload?: () => void): MuseekaInstrument {
  const sampleMap = createSampleMap(instrument);
  const synth = sampleMap
    ? new Tone.Sampler({
        urls: sampleMap,
        curve: "exponential",
        onload,
        release: instrument === "low_pad" || instrument === "warm_pad" ? 1.4 : 0.45
      })
    : new Tone.PolySynth(Tone.Synth);

  if (!sampleMap) {
    queueMicrotask(() => onload?.());
  }

  return synth.connect(output);
}

/** Browsers only let sound start from a click: call this inside one when the music comes later. */
export const allowSound = () => Tone.start();

export class AudioEngine {
  private started = false;
  private masterVolume = 0.8;
  private triggerStates = new Map<string, TriggerState>();
  private continuousVoices = new Map<string, ContinuousVoice>();
  private output = new Tone.Gain(1);
  private analyser = new Tone.Analyser("waveform", 2048);
  private recorder: Tone.Recorder | null = null;
  private analysisAccumulator: AnalysisAccumulator | null = null;
  private instruments = new Map<InstrumentId, MuseekaInstrument>();
  private samplesLoading = false;
  private samplePreparation: Promise<void> | null = null;
  private loadedSampleInstruments = new Set<InstrumentId>();
  private sampleProgressListeners = new Set<(progress: SampleLoadProgress) => void>();
  private readonly sampleInstrumentIds: InstrumentId[];
  private readonly limiter = new Tone.Limiter(-1.5);
  private readonly reverb = new Tone.Reverb({ decay: 3.8, preDelay: 0.03, wet: 1 });
  private readonly reverbSend = new Tone.Gain(0.3);
  private pendingNotes: NoteEvent[] = [];
  /** What the objects that sang still have to play, by moment of the path. */
  private later: Array<{ time: number; strike: Strike }> = [];
  /** The moment the path was taken up at: what is listened to before that stays silent. */
  private from = 0;
  /** The last moment played, and the one up to which everything has been handed to Tone. */
  private sent = { at: 0, until: 0 };
  /** When the path would have begun, on the clock of the sound. */
  private origin = 0;

  constructor(options: AudioEngineOptions = {}) {
    this.sampleInstrumentIds = options.instruments?.length ? options.instruments : ALL_INSTRUMENTS;
    Tone.getContext().lookAhead = LOOK_AHEAD;
    this.limiter.toDestination();
    this.output.connect(this.limiter);
    this.output.chain(this.reverbSend, this.reverb, this.limiter);
    this.output.connect(this.analyser);
  }

  /** Notes sounded since the last call. */
  takeNotes(): NoteEvent[] {
    if (this.pendingNotes.length === 0) return [];
    const notes = this.pendingNotes;
    this.pendingNotes = [];
    return notes;
  }

  async start() {
    if (!this.started) {
      await Tone.start();
      void this.prepareSamples();
      this.started = true;
      this.setMasterVolume(this.masterVolume);
    }
  }

  prepareSamples(onProgress?: (progress: SampleLoadProgress) => void): Promise<void> {
    if (onProgress) {
      this.sampleProgressListeners.add(onProgress);
      onProgress(this.currentSampleProgress());
    }

    if (!this.samplePreparation) {
      this.samplesLoading = true;
      this.preloadInstruments();
      this.samplePreparation = Tone.loaded()
        .then(() => {
          for (const id of this.sampleInstrumentIds) {
            this.loadedSampleInstruments.add(id);
          }
          this.emitSampleProgress();
        })
        .finally(() => {
          this.samplesLoading = false;
        });
    }

    return onProgress
      ? this.samplePreparation.finally(() => {
          this.sampleProgressListeners.delete(onProgress);
        })
      : this.samplePreparation;
  }

  /** Loads one instrument. Throws when its sounds cannot be fetched; asking again tries again. */
  async prepareInstrument(instrument: InstrumentId) {
    const voice = this.getPooledInstrument(instrument);
    await Tone.loaded().catch(() => {});
    if (!(voice instanceof Tone.Sampler) || voice.loaded) return;
    if (this.instruments.get(instrument) === voice) this.instruments.delete(instrument);
    voice.dispose();
    throw new Error(`The sounds of ${instrument} could not be loaded.`);
  }

  /** Fades everything out, as when a recording is paused, until told otherwise. */
  hush(quiet: boolean) {
    this.output.gain.rampTo(quiet ? 0 : 1, 0.08);
  }

  setMasterVolume(volume: number) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    Tone.Destination.volume.value = Tone.gainToDb(Math.max(0.0001, this.masterVolume));
  }

  /** Forgets what was ringing and what was still to come, and takes the path up at the moment `from`. */
  reset(from = 0) {
    for (const voice of this.continuousVoices.values()) {
      voice.synth.releaseAll();
      voice.active = false;
      voice.everTriggered = false;
    }
    this.triggerStates.clear();
    this.pendingNotes = [];
    this.later = [];
    this.from = from - 1e-6; // moments are only that exact
    if (from < this.sent.at || from > this.sent.until) this.sent = { at: from, until: from };
  }

  dispose() {
    for (const voice of this.continuousVoices.values()) {
      voice.synth.dispose();
    }
    for (const instrument of this.instruments.values()) {
      instrument.dispose();
    }
    this.recorder?.dispose();
    this.analyser.dispose();
    this.reverbSend.dispose();
    this.reverb.dispose();
    this.limiter.dispose();
    this.output.dispose();
    this.continuousVoices.clear();
    this.instruments.clear();
  }

  /** When true (free-fly mode), a looser pass still makes an object sing. */
  private permissivePeakGuard = false;

  setPermissivePeakGuard(value: boolean) {
    this.permissivePeakGuard = value;
  }

  /**
   * Finds out what sings at a moment of the path; `play` makes it heard. `firefly`
   * tells apart those that fly together: each touches objects on its own.
   */
  listen(objects: SoundObject[], encounters: Encounter[], time: number, firefly = 0) {
    if (!this.started) {
      return;
    }

    const encounterById = new Map(encounters.map((encounter) => [encounter.objectId, encounter]));

    for (const object of objects) {
      const encounter = encounterById.get(object.id);
      if (!encounter) continue;

      const touch = `${firefly} ${object.id}`;
      if (object.trigger.mode === "continuous") {
        if (time >= this.from) this.updateContinuous(touch, object, encounter);
      } else {
        this.updateTriggered(touch, object, encounter, time);
      }
    }
  }

  /**
   * Plays what was found up to `time`, the moment of the path it is now, and the
   * little that follows; everything left when `over`. `rate`: seconds of the path in a second.
   */
  play(time: number, { rate = 1, over = false } = {}) {
    if (!this.started) return;
    const now = Tone.now();
    const origin = now - time / rate;
    this.origin = Math.abs(origin - this.origin) < TREMBLE ? this.origin + (origin - this.origin) * 0.1 : origin;
    const until = over ? Infinity : time + AHEAD * rate;
    for (const { time: moment, strike } of this.later) if (moment <= until) this.strike(strike, Math.max(now - LOOK_AHEAD, this.origin + moment / rate));
    this.later = this.later.filter(({ time: moment }) => moment > until);
    this.sent = { at: time, until };
    this.accumulateRecordingAnalysis();
  }

  /** Sounds an object, or just a voice, without anyone flying past it. */
  triggerPreview({ id, audio }: Pick<SoundObject, "id" | "audio">, lateBy = 0) {
    const now = Tone.now() - Math.min(LOOK_AHEAD, lateBy);
    for (const strike of strikesOf(audio, { volume: 0.9 })) this.strike(strike, now + strike.dt);
    this.pendingNotes.push({ objectId: id, notes: this.notesForGenerator(audio) });
  }

  private mappedParams(object: SoundObject, encounter: Encounter): MappedParams {
    return Object.fromEntries(object.mappings.map((mapping) => [mapping.output, evaluateMapping(encounter, mapping)])) as MappedParams;
  }

  private preloadInstruments() {
    for (const id of this.sampleInstrumentIds) {
      this.getPooledInstrument(id);
    }
  }

  private getPooledInstrument(instrument: InstrumentId): MuseekaInstrument {
    let synth = this.instruments.get(instrument);
    if (!synth) {
      synth = createInstrument(instrument, this.output, () => {
        this.loadedSampleInstruments.add(instrument);
        this.emitSampleProgress();
      });
      this.instruments.set(instrument, synth);
    } else if (synth instanceof Tone.Sampler && synth.loaded) {
      this.loadedSampleInstruments.add(instrument);
    }
    return synth;
  }

  private updateContinuous(touch: string, object: SoundObject, encounter: Encounter) {
    const params = this.mappedParams(object, encounter);
    const volume = Math.max(0, Math.min(1, params.volume ?? encounter.field.intensity));
    let voice = this.continuousVoices.get(touch);

    if (!voice) {
      voice = { synth: createInstrument(object.audio.instrument, this.output), notes: this.notesForGenerator(object.audio), activeNotes: [], active: false, everTriggered: false };
      this.continuousVoices.set(touch, voice);
    }

    voice.synth.volume.value = Tone.gainToDb(Math.max(0.0001, volume * 0.28));

    // Drone-on fires once per session (matches simulator semantics).
    if (encounter.field.intensity >= object.trigger.threshold && !voice.active && !voice.everTriggered) {
      voice.activeNotes = voice.notes.map((note) => transposeNote(note, params.pitchSemitones ?? 0));
      voice.synth.triggerAttack(voice.activeNotes, Tone.now(), 0.45);
      voice.active = true;
      voice.everTriggered = true;
      this.pendingNotes.push({ objectId: object.id, notes: voice.activeNotes });
    }

    if (encounter.field.intensity < object.trigger.threshold * 0.5 && voice.active) {
      voice.synth.triggerRelease(voice.activeNotes.length > 0 ? voice.activeNotes : voice.notes);
      voice.activeNotes = [];
      voice.active = false;
    }
  }

  private updateTriggered(touch: string, object: SoundObject, encounter: Encounter, time: number) {
    let state = this.triggerStates.get(touch);
    if (!state) {
      state = restingTrigger();
      this.triggerStates.set(touch, state);
    }
    const guard = this.permissivePeakGuard ? FREE_GUARD : PATH_GUARD;
    if (stepTrigger(state, object.trigger, encounter.field.intensity, time, guard)) this.sing(object, encounter, time);
  }

  private sing(object: SoundObject, encounter: Encounter, time: number) {
    const strikes = strikesOf(object.audio, this.mappedParams(object, encounter)).map((strike) => ({ time: time + strike.dt, strike }));
    if (time < this.from) {
      // It sang before the path was taken up: only the rest of it is still to come.
      const resumed = Math.max(this.from, this.sent.until);
      this.later.push(...strikes.filter((strike) => strike.time >= resumed));
      return;
    }
    this.later.push(...strikes);
    this.pendingNotes.push({ objectId: object.id, notes: this.notesForGenerator(object.audio) });
  }

  async startDebugRecording() {
    await this.start();
    if (!Tone.Recorder.supported) {
      throw new Error("MediaRecorder is not supported in this browser.");
    }
    if (this.recorder) {
      await this.stopDebugRecording();
    }

    this.recorder = new Tone.Recorder();
    this.output.connect(this.recorder);
    this.analysisAccumulator = { squareSum: 0, peak: 0, zeroCrossings: 0, samples: 0, frames: 0 };
    await this.recorder.start();
  }

  async stopDebugRecording(): Promise<AudioDebugRecording> {
    if (!this.recorder) {
      throw new Error("No audio debug recording is running.");
    }

    const recorder = this.recorder;
    this.recorder = null;
    const blob = await recorder.stop();
    this.output.disconnect(recorder);
    recorder.dispose();
    const analysis = this.getAccumulatedAnalysis();
    this.analysisAccumulator = null;
    return { blob, analysis };
  }

  getAnalysisSnapshot(): AudioDebugAnalysis {
    const data = this.getWaveform();
    return this.analyzeWaveform(data, 1);
  }

  private notesForGenerator(generator: AudioGenerator): string[] {
    switch (generator.generator) {
      case "note":
        return [generator.baseNote];
      case "chord":
      case "drone":
        return generator.notes;
      case "phrase":
        return generator.notes.map((note) => note.note);
      case "percussion":
        return ["C2"];
    }
  }

  private strike({ instrument, notes, duration, velocity, volume }: Strike, time: number) {
    const voice = this.getPooledInstrument(instrument);
    // An instrument outside the preloaded set is still fetching: Tone throws
    // if asked to play it, which would take the whole frame loop down.
    if (voice instanceof Tone.Sampler && !voice.loaded) return;
    voice.volume.value = Tone.gainToDb(Math.max(0.0001, volume));
    voice.triggerAttackRelease(notes, toneDuration(duration), time, velocity);
  }

  private getWaveform(): Float32Array {
    const value = this.analyser.getValue();
    return Array.isArray(value) ? value[0] : value;
  }

  private accumulateRecordingAnalysis() {
    if (!this.analysisAccumulator) {
      return;
    }

    const data = this.getWaveform();
    let previous = data[0] ?? 0;
    for (const sample of data) {
      const abs = Math.abs(sample);
      this.analysisAccumulator.squareSum += sample * sample;
      this.analysisAccumulator.peak = Math.max(this.analysisAccumulator.peak, abs);
      if ((previous < 0 && sample >= 0) || (previous >= 0 && sample < 0)) {
        this.analysisAccumulator.zeroCrossings += 1;
      }
      previous = sample;
    }
    this.analysisAccumulator.samples += data.length;
    this.analysisAccumulator.frames += 1;
  }

  private getAccumulatedAnalysis(): AudioDebugAnalysis {
    const acc = this.analysisAccumulator;
    if (!acc || acc.samples === 0) {
      return this.getAnalysisSnapshot();
    }

    return {
      rms: Math.sqrt(acc.squareSum / acc.samples),
      peak: acc.peak,
      zeroCrossingRate: acc.zeroCrossings / acc.samples,
      frames: acc.frames,
      samples: acc.samples,
      activeContinuousVoices: [...this.continuousVoices.values()].filter((voice) => voice.active).length
    };
  }

  private analyzeWaveform(data: Float32Array, frames: number): AudioDebugAnalysis {
    let squareSum = 0;
    let peak = 0;
    let zeroCrossings = 0;
    let previous = data[0] ?? 0;

    for (const sample of data) {
      squareSum += sample * sample;
      peak = Math.max(peak, Math.abs(sample));
      if ((previous < 0 && sample >= 0) || (previous >= 0 && sample < 0)) {
        zeroCrossings += 1;
      }
      previous = sample;
    }

    return {
      rms: data.length > 0 ? Math.sqrt(squareSum / data.length) : 0,
      peak,
      zeroCrossingRate: data.length > 0 ? zeroCrossings / data.length : 0,
      frames,
      samples: data.length,
      activeContinuousVoices: [...this.continuousVoices.values()].filter((voice) => voice.active).length
    };
  }

  private currentSampleProgress(): SampleLoadProgress {
    const total = this.sampleInstrumentIds.length;
    const loaded = Math.min(total, this.loadedSampleInstruments.size);
    return {
      loaded,
      total,
      percent: total > 0 ? Math.round((loaded / total) * 100) : 100,
      ready: loaded >= total
    };
  }

  private emitSampleProgress() {
    const progress = this.currentSampleProgress();
    for (const listener of this.sampleProgressListeners) {
      listener(progress);
    }
  }
}
