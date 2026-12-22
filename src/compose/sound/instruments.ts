import type { VoiceId } from "../voices";
import { CYMBAL, DRUMS } from "../perform";
import { beatKit, KITS, type KitId } from "./drums";
import { nearest, recordings, type Recording, type RecordingId } from "./samples";

/** A note to play now or soon. Times are in seconds, on the clock of the context. */
export type Note = { midi: number; velocity: number; at: number; length: number };
export type Play = (note: Note) => void;

type Maker = (context: BaseAudioContext, out: AudioNode, samples: Recording[]) => Play;

const pitchOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Touch = { attack: number; release: number; sink?: { to: number; in: number } };

/** Opens a gain on time and lets it fall after the note. Returns the moment it has gone silent. */
function shape(gain: AudioParam, { at, length }: Note, peak: number, { attack, release, sink }: Touch): number {
  const top = at + Math.min(attack, length * 0.6);
  const end = Math.max(top, at + length);
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(peak, top);
  if (sink) gain.setTargetAtTime(peak * sink.to, top, sink.in);
  gain.setTargetAtTime(0, end, release / 5);
  return end + release * 1.6;
}

function lowpass(context: BaseAudioContext, frequency: number): BiquadFilterNode {
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  // A gentle slope, without the bump that would make it sing.
  filter.Q.value = -3;
  filter.frequency.value = Math.min(context.sampleRate / 2.2, frequency);
  return filter;
}

function side(context: BaseAudioContext, pan: number, out: AudioNode): AudioNode {
  const node = context.createStereoPanner();
  node.pan.value = pan;
  node.connect(out);
  return node;
}

// ─── Recorded instruments ────────────────────────────────────────────────

type Take = Touch & { dark?: number; bright?: number; skip?: number; longest?: number };

/** A soft touch is quieter and darker, as on any instrument. */
const recorded = ({ dark = 900, bright = 9000, skip = 0, longest = Infinity, ...touch }: Take): Maker =>
  (context, out, samples) => (note) => {
    const { pitch, buffer } = nearest(samples, note.midi);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** ((note.midi - pitch) / 12);
    const tone = lowpass(context, dark + (bright - dark) * note.velocity ** 1.5 + pitchOf(note.midi) * 2);
    const gain = context.createGain();
    const end = shape(gain.gain, { ...note, length: Math.min(note.length, longest) }, note.velocity ** 1.4, touch);
    source.connect(tone).connect(gain).connect(out);
    source.start(note.at, skip);
    source.stop(end);
  };

/** A bow has a length: long notes take several strokes, each a little under the next. */
const bowed = (stroke: number, take: Take): Maker => (context, out, samples) => {
  const play = recorded(take)(context, out, samples);
  return (note) => {
    const strokes = Math.max(1, Math.ceil(note.length / stroke));
    const length = note.length / strokes;
    for (let index = 0; index < strokes; index++) play({ ...note, at: note.at + index * length, length });
  };
};

/** Places in a section of violins: where they sit, how they tune, and when they enter the recording. */
const DESKS = [{ pan: -0.7, tune: -0.07, from: 0.2 }, { pan: 0, tune: 0.01, from: 0.55 }, { pan: 0.7, tune: 0.08, from: 0.9 }];

const ensemble: Maker = (context, out, samples) => (note) => {
  const { pitch, buffer } = nearest(samples, note.midi);
  const tone = lowpass(context, 2400 + 5200 * note.velocity);
  const gain = context.createGain();
  const end = shape(gain.gain, note, note.velocity ** 1.3 * 0.6, { attack: 0.26, release: 0.7 });
  tone.connect(gain).connect(out);
  for (const { pan, tune, from } of DESKS) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** ((note.midi - pitch + tune) / 12);
    source.connect(side(context, pan, tone));
    source.start(note.at, from);
    source.stop(end);
  }
};

// ─── Invented instruments ────────────────────────────────────────────────

/** A steady tone from the strength of its harmonics. */
function timbre(context: BaseAudioContext, strengths: number[]): PeriodicWave {
  const imaginary = new Float32Array([0, ...strengths]);
  return context.createPeriodicWave(new Float32Array(imaginary.length), imaginary, { disableNormalization: true });
}

const SAW = Array.from({ length: 40 }, (_, index) => 0.6 / (index + 1));

/** The thin square of old consoles, high for only a part of each turn. */
const pulse = (part: number) => Array.from({ length: 48 }, (_, index) => (Math.sin(Math.PI * (index + 1) * part) * 0.9) / (index + 1));

function sing(context: BaseAudioContext, note: Note, wave: PeriodicWave, cents = 0): OscillatorNode {
  const voice = context.createOscillator();
  voice.setPeriodicWave(wave);
  voice.frequency.value = pitchOf(note.midi);
  voice.detune.value = cents;
  return voice;
}

/** A trembling of the pitch that settles in once a note lasts. */
function tremble(context: BaseAudioContext, note: Note, voices: OscillatorNode[], { speed, cents, after }: { speed: number; cents: number; after: number }, end: number) {
  if (note.length < after + 0.15) return;
  const wave = context.createOscillator();
  wave.frequency.value = speed;
  const depth = context.createGain();
  depth.gain.setValueAtTime(0, note.at);
  depth.gain.setValueAtTime(0, note.at + after);
  depth.gain.linearRampToValueAtTime(cents, note.at + after + 0.4);
  wave.connect(depth);
  for (const voice of voices) depth.connect(voice.detune);
  wave.start(note.at);
  wave.stop(end);
}

const level = (context: BaseAudioContext, value: number, out: AudioNode) => {
  const gain = context.createGain();
  gain.gain.value = value;
  gain.connect(out);
  return gain;
};

/** A cloud of slightly detuned voices that opens as it swells. */
const mist: Maker = (context, out) => {
  const [saw, soft] = [timbre(context, SAW), timbre(context, [0.8, 0, 0.08])];
  return (note) => {
    const bright = 600 + 2500 * note.velocity;
    const tone = lowpass(context, bright);
    tone.frequency.setValueAtTime(320, note.at);
    tone.frequency.linearRampToValueAtTime(bright, note.at + Math.min(1.4, note.length * 0.7));
    const gain = context.createGain();
    const end = shape(gain.gain, note, note.velocity ** 1.2 * 0.13, { attack: 0.4, release: 1.1 });
    tone.connect(gain).connect(out);
    const voices: Array<[OscillatorNode, number]> = [
      [sing(context, note, saw, -7), -0.6],
      [sing(context, note, saw, 7), 0.6],
      [sing(context, { ...note, midi: note.midi - 12 }, soft), 0]
    ];
    for (const [voice, pan] of voices) {
      voice.connect(side(context, pan, tone));
      voice.start(note.at);
      voice.stop(end);
    }
  };
};

/** Resonances of an open mouth, which turn a buzz into a vowel. */
const VOWEL = [
  { frequency: 480, q: 3.5, gain: 1 },
  { frequency: 860, q: 5, gain: 0.62 },
  { frequency: 2650, q: 8, gain: 0.3 },
  { frequency: 3400, q: 9, gain: 0.16 }
];

const choir: Maker = (context, out) => {
  const buzz = timbre(context, SAW);
  const mouth = context.createGain();
  for (const { frequency, q, gain } of VOWEL) {
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = frequency;
    filter.Q.value = q;
    mouth.connect(filter).connect(level(context, gain, out));
  }
  mouth.connect(lowpass(context, 420)).connect(level(context, 0.35, out));
  return (note) => {
    const gain = context.createGain();
    const end = shape(gain.gain, note, note.velocity ** 1.2 * 0.24, { attack: 0.2, release: 0.55 });
    gain.connect(mouth);
    const singers = [-9, 1, 10].map((cents, index) => {
      const voice = sing(context, note, buzz, cents);
      voice.connect(side(context, (index - 1) * 0.7, gain));
      voice.start(note.at);
      voice.stop(end);
      return voice;
    });
    tremble(context, note, singers, { speed: 5.1, cents: 13, after: 0.25 }, end);
  };
};

/** Steel teeth plucked by a turning cylinder: a pure tone, and a bright tick that dies at once. */
const TEETH = [
  { ratio: 1, gain: 0.62, decay: 0.62 },
  { ratio: 2.005, gain: 0.1, decay: 0.34 },
  { ratio: 3.01, gain: 0.07, decay: 0.2 },
  { ratio: 6.27, gain: 0.1, decay: 0.05 }
];

const musicbox: Maker = (context, out) => (note) => {
  for (const { ratio, gain: strength, decay } of TEETH) {
    const pitch = pitchOf(note.midi) * ratio;
    if (pitch > 15000) continue;
    const voice = context.createOscillator();
    voice.frequency.value = pitch;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, note.at);
    gain.gain.linearRampToValueAtTime(strength * note.velocity ** 1.3, note.at + 0.002);
    gain.gain.setTargetAtTime(0, note.at + 0.002, decay);
    voice.connect(gain).connect(out);
    voice.start(note.at);
    voice.stop(note.at + decay * 7);
  }
};

/** Two seconds of breath, always the same. */
function breath(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7;
  for (let index = 0; index < data.length; index++) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    data[index] = seed / 0x3fffffff - 1;
  }
  return buffer;
}

const ocarina: Maker = (context, out) => {
  const clay = timbre(context, [1, 0.09, 0.045, 0.012]);
  const air = breath(context);
  return (note) => {
    const gain = context.createGain();
    const end = shape(gain.gain, note, note.velocity ** 1.2 * 0.4, { attack: 0.045, release: 0.13 });
    gain.connect(out);
    const voice = sing(context, note, clay);
    // The breath reaches the pitch from just below.
    voice.detune.setValueAtTime(-28, note.at);
    voice.detune.linearRampToValueAtTime(0, note.at + 0.07);
    voice.connect(gain);
    tremble(context, note, [voice], { speed: 4.9, cents: 9, after: 0.3 }, end);
    const wind = context.createBufferSource();
    wind.buffer = air;
    wind.loop = true;
    const mouth = context.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.frequency.value = pitchOf(note.midi) * 2;
    mouth.Q.value = 1.2;
    wind.connect(mouth).connect(level(context, 0.05, gain));
    for (const source of [voice, wind]) {
      source.start(note.at);
      source.stop(end);
    }
  };
};

/** Lead, arpeggio or bass of an old console, by its wave and its touch. */
const console8 = (strengths: number[], peak: number, touch: Touch, cutoff: number, held: number): Maker => (context, out) => {
  const wave = timbre(context, strengths);
  const tone = lowpass(context, cutoff);
  tone.connect(out);
  return (note) => {
    const heard = { ...note, length: note.length * held };
    const gain = context.createGain();
    const end = shape(gain.gain, heard, peak * (0.55 + 0.45 * note.velocity), touch);
    const voice = sing(context, note, wave);
    voice.connect(gain).connect(tone);
    tremble(context, heard, [voice], { speed: 6, cents: 14, after: 0.22 }, end);
    voice.start(note.at);
    voice.stop(end);
  };
};

const TRIANGLE = Array.from({ length: 15 }, (_, index) => (index % 2 ? 0 : (index % 4 ? -1 : 1) / (index + 1) ** 2));

/** A round bass, with enough harmonics to be heard on a small speaker. */
const sub: Maker = (context, out) => {
  const wave = timbre(context, [1, 0.32, 0.14, 0.05, 0.02]);
  return (note) => {
    const gain = context.createGain();
    const end = shape(gain.gain, note, note.velocity ** 1.2 * 0.5, { attack: 0.012, release: 0.16, sink: { to: 0.62, in: 0.35 } });
    const voice = sing(context, note, wave);
    voice.connect(gain).connect(out);
    voice.start(note.at);
    voice.stop(end);
  };
};

// ─── Drums ───────────────────────────────────────────────────────────────

const SEATS: Record<number, number> = { [DRUMS.low]: 0, [DRUMS.bright]: 0.06, [DRUMS.grain]: 0.32, [DRUMS.wood]: -0.34, [CYMBAL]: -0.12 };

const kits = new Map<string, ReturnType<typeof beatKit>>();

const drums = (id: KitId): Maker => (context, out) => {
  const key = `${id} ${context.sampleRate}`;
  const waves = kits.get(key) ?? beatKit(id, context.sampleRate);
  kits.set(key, waves);
  const skins = new Map(
    [...waves].map(([midi, { samples, gain }]) => {
      const buffer = context.createBuffer(1, samples.length, context.sampleRate);
      buffer.copyToChannel(samples, 0);
      return [midi, { buffer, seat: level(context, gain, side(context, SEATS[midi], out)) }];
    })
  );
  return (note) => {
    const skin = skins.get(note.midi);
    if (!skin) return;
    const source = context.createBufferSource();
    source.buffer = skin.buffer;
    const tone = lowpass(context, 1800 + 16000 * note.velocity ** 1.6);
    source.connect(tone).connect(level(context, note.velocity ** 1.5, skin.seat));
    source.start(note.at);
  };
};

// ─── The band ────────────────────────────────────────────────────────────

const VOICES: Record<VoiceId, { recording?: RecordingId; make: Maker }> = {
  piano: { recording: "piano", make: recorded({ attack: 0.001, release: 0.45, dark: 1000, bright: 11000 }) },
  harp: { recording: "harp", make: recorded({ attack: 0.001, release: 1.3, dark: 1900, bright: 14000 }) },
  guitar: { recording: "guitar", make: recorded({ attack: 0.001, release: 0.4, dark: 1500, bright: 11000 }) },
  bells: { recording: "bells", make: recorded({ attack: 0.001, release: 0.9, dark: 2500, bright: 12000 }) },
  bass: { recording: "bass", make: recorded({ attack: 0.003, release: 0.12, dark: 450, bright: 2800 }) },
  flute: { recording: "flute", make: recorded({ attack: 0.03, release: 0.16, skip: 0.015, dark: 2600, bright: 14000 }) },
  violin: { recording: "violin", make: bowed(6, { attack: 0.045, release: 0.24, skip: 0.02, dark: 2200, bright: 11000 }) },
  cello: { recording: "cello", make: bowed(2.1, { attack: 0.04, release: 0.3, skip: 0.035, dark: 1300, bright: 7500 }) },
  horn: { recording: "horn", make: recorded({ attack: 0.035, release: 0.28, skip: 0.04, dark: 700, bright: 6500 }) },
  strings: { recording: "violin", make: ensemble },
  bows: { recording: "violin", make: recorded({ attack: 0.008, release: 0.14, dark: 2000, bright: 10000, skip: 0.03, longest: 0.13 }) },
  mist: { make: mist },
  choir: { make: choir },
  musicbox: { make: musicbox },
  ocarina: { make: ocarina },
  sub: { make: sub },
  chip: { make: console8(pulse(0.25), 0.2, { attack: 0.002, release: 0.04, sink: { to: 0.5, in: 0.09 } }, 6500, 0.92) },
  chipbass: { make: console8(TRIANGLE.map((value, index) => value + pulse(0.5)[index] * 0.12), 0.5, { attack: 0.002, release: 0.03 }, 3500, 0.86) },
  ...(Object.fromEntries(KITS.map((id) => [id, { make: drums(id) }])) as Record<KitId, { make: Maker }>)
};

/** Whether a voice is a recording of someone playing, whom the credits must name. */
export const isRecorded = (voice: VoiceId) => VOICES[voice].recording !== undefined;

/** Prepares an instrument that plays into `out`, once its recordings have arrived. */
export async function createInstrument(context: BaseAudioContext, voice: VoiceId, out: AudioNode): Promise<Play> {
  const { recording, make } = VOICES[voice];
  return make(context, out, recording ? await recordings(recording) : []);
}
