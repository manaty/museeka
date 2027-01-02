import type { Stroke } from "../expression";
import { inflect, swell } from "./articulation";
import type { VoiceId } from "../voices";
import { CYMBAL, DRUMS } from "../perform";
import { beatKit, KITS, type KitId } from "./drums";
import { nearest, recordings, type Recording, type RecordingId } from "./samples";

/** A note to play now or soon. Times are in seconds, on the clock of the context. */
export type Note = { midi: number; velocity: number; at: number; length: number; blue?: boolean; stroke?: Stroke };
export type Play = (note: Note) => void;

type Maker = (context: BaseAudioContext, out: AudioNode, samples: Recording[]) => Play;

const pitchOf = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

type Touch = { attack: number; release: number; sink?: { to: number; in: number } };

/** Opens a gain on time and lets it fall after the note. Returns the moment it has gone silent. */
function shape(gain: AudioParam, { at, length, stroke }: Note, peak: number, { attack, release, sink }: Touch): number {
  if (stroke) {
    if (stroke.linked) attack = Math.min(0.018, attack);
    if (stroke.technique === "spiccato" || stroke.technique === "accent") attack *= 0.38;
    if (["spiccato", "staccato", "detache", "mute", "roll", "tremolo", "breath"].includes(stroke.technique)) release = Math.min(release, 0.05);
    if (stroke.technique === "pedal") release = Math.max(release, 0.85);
  }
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

type Take = Touch & { dark?: number; bright?: number; skip?: number; longest?: number; bends?: boolean };

/** The way into a blue note, in semitones around it: from well below, to a place that no key of a piano plays. */
const BEND = { from: -0.8, to: 0.2, seconds: 0.13 };

/** A soft touch is quieter and darker, as on any instrument. */
const recorded =
  ({ dark = 900, bright = 9000, skip = 0, longest = Infinity, bends = false, ...touch }: Take): Maker =>
  (context, out, samples) =>
  (note) => {
    const { pitch, buffer } = nearest(samples, note.midi);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const speed = (by = 0) => 2 ** ((note.midi + by - pitch) / 12);
    source.playbackRate.value = speed();
    if (bends && note.blue) {
      source.playbackRate.setValueAtTime(speed(BEND.from), note.at);
      source.playbackRate.linearRampToValueAtTime(speed(BEND.to), note.at + BEND.seconds);
    }
    const tone = lowpass(context, dark + (bright - dark) * note.velocity ** 1.5 + pitchOf(note.midi) * 2);
    const gain = context.createGain();
    const end = shape(gain.gain, { ...note, length: Math.min(note.length, longest) }, note.velocity ** 1.4, touch);
    inflect(context, note, source.detune, end);
    if (note.stroke?.technique === "mute") tone.frequency.value *= 0.24;
    source
      .connect(tone)
      .connect(gain)
      .connect(swell(context, note, out));
    const offset = note.stroke?.linked ? 0.085 : note.stroke?.alternate ? 0.004 : 0;
    source.start(note.at, Math.min(buffer.duration * 0.45, skip + offset));
    source.stop(end);
  };

/** A bow has a length: long notes take several strokes, each a little under the next. */
const bowed =
  (stroke: number, take: Take): Maker =>
  (context, out, samples) => {
    const play = recorded(take)(context, out, samples);
    return (note) => {
      const strokes = Math.max(1, Math.ceil(note.length / stroke));
      const length = note.length / strokes;
      for (let index = 0; index < strokes; index++) play({ ...note, at: note.at + index * length, length });
    };
  };

/** A place among those who play the same notes: where it sits, how it tunes in semitones, and when it enters the recording. */
type Desk = { pan: number; tune: number; from: number };

const VIOLINS: Desk[] = [
  { pan: -0.7, tune: -0.07, from: 0.2 },
  { pan: 0, tune: 0.01, from: 0.55 },
  { pan: 0.7, tune: 0.08, from: 0.9 }
];
const TRUMPETS: Desk[] = [
  { pan: -0.5, tune: -0.06, from: 0.012 },
  { pan: 0, tune: 0.01, from: 0 },
  { pan: 0.5, tune: 0.07, from: 0.02 }
];
/** The strings of a piano that nobody has tuned for years. */
const WORN: Desk[] = [
  { pan: -0.3, tune: -0.09, from: 0 },
  { pan: 0.3, tune: 0.09, from: 0 }
];
/** A harpsichord key pulls two strings, the second an octave higher. */
const CHOIRS: Desk[] = [
  { pan: -0.15, tune: 0, from: 0 },
  { pan: 0.15, tune: 12.02, from: 0 }
];

const ensemble =
  (desks: Desk[], { dark = 2400, bright = 7600, ...touch }: Take): Maker =>
  (context, out, samples) =>
  (note) => {
    const { pitch, buffer } = nearest(samples, note.midi);
    const tone = lowpass(context, dark + (bright - dark) * note.velocity);
    const gain = context.createGain();
    const end = shape(gain.gain, note, note.velocity ** 1.3 * 0.6, touch);
    tone.connect(gain).connect(swell(context, note, out));
    for (const { pan, tune, from } of desks) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 2 ** ((note.midi - pitch + tune) / 12);
      source.connect(side(context, pan, tone));
      inflect(context, note, source.detune, end);
      if (note.stroke?.technique === "mute") tone.frequency.value = 1100;
      source.start(note.at, from);
      source.stop(end);
    }
  };

/** An amplifier asked for more than it can give: it rounds off every wave, and a note that fades still fills it. */
const overdriven =
  (make: Maker): Maker =>
  (context, out, samples) => {
    const amplifier = context.createWaveShaper();
    amplifier.curve = Float32Array.from({ length: 2049 }, (_, index) => Math.tanh((index / 1024 - 1) * 14));
    amplifier.oversample = "2x";
    const speaker = lowpass(context, 4200);
    amplifier.connect(speaker).connect(level(context, 0.3, out));
    return make(context, amplifier, samples);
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

/** Seconds a computed string is left to ring. */
const RINGS = 2.5;

/** Strings plucked near their end, computed one every four semitones: the wave runs along each of them, and comes back duller each time. */
function strings(context: BaseAudioContext, lowest: number, highest: number): Recording[] {
  const { sampleRate: rate } = context;
  return Array.from({ length: Math.ceil((highest - lowest) / 4) + 1 }, (_, index) => {
    const period = Math.round(rate / pitchOf(lowest + index * 4));
    const buffer = context.createBuffer(1, Math.round(rate * RINGS), rate);
    const wave = buffer.getChannelData(0);
    // The quill holds the string an eighth of the way, then lets it go.
    for (let at = 0; at < period; at++) wave[at] = at < period / 8 ? 0.5 : -0.5 / 7;
    const kept = 0.001 ** (period / rate / (RINGS * 1.6 - index * 0.2));
    for (let at = period; at < wave.length; at++) wave[at] = kept * (0.72 * wave[at - period] + 0.28 * (wave[at - period - 1] ?? 0));
    return { pitch: 69 + 12 * Math.log2(rate / (period + 0.28) / 440), buffer };
  });
}

/** Quills pull every string with the same strength: a harpsichord cannot play softer or louder. */
const harpsichord: Maker = (context, out) => {
  const play = ensemble(CHOIRS, { attack: 0.001, release: 0.12, dark: 9000, bright: 9000 })(context, out, strings(context, 41, 101));
  return (note) => play({ ...note, velocity: 0.7 });
};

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
    tone.connect(gain).connect(swell(context, note, out));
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
    gain.connect(swell(context, note, mouth));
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
    if (note.stroke) gain.gain.setTargetAtTime(0, note.at + note.length, 0.035);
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
    gain.connect(swell(context, note, out));
    const voice = sing(context, note, clay);
    // The breath reaches the pitch from just below.
    if (!note.stroke?.linked) {
      voice.detune.setValueAtTime(-28, note.at);
      voice.detune.linearRampToValueAtTime(0, note.at + 0.07);
    }
    inflect(context, note, voice.detune, end);

    if (note.stroke?.technique === "mute") voice.connect(lowpass(context, 480)).connect(gain);
    else voice.connect(gain);
    if (!note.stroke?.vibrato) tremble(context, note, [voice], { speed: 4.9, cents: 9, after: 0.3 }, end);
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

/** Hammers on thin metal rods: a round tone, a small bell that dies at once, and a growl when they are struck hard. */
const epiano: Maker = (context, out) => (note) => {
  const pitch = pitchOf(note.midi);
  const gain = context.createGain();
  const end = shape(gain.gain, note, note.velocity ** 1.2 * 0.4, { attack: 0.002, release: 0.2, sink: { to: 0.2, in: 0.9 } });
  gain.connect(out);
  const tone = context.createOscillator();
  tone.frequency.value = pitch;
  tone.connect(gain);
  // Each of them bends the tone faster than the ear can follow, and hears its own colour.
  const colors = [1, 14].map((ratio) => {
    const color = context.createOscillator();
    color.frequency.value = Math.min(12000, pitch * ratio);
    const depth = context.createGain();
    depth.gain.setValueAtTime(pitch * (ratio === 1 ? 1.5 * note.velocity : 0.5), note.at);
    depth.gain.setTargetAtTime(ratio === 1 ? pitch * 0.2 : 0, note.at, ratio === 1 ? 0.35 : 0.04);
    color.connect(depth).connect(tone.frequency);
    return color;
  });
  for (const voice of [tone, ...colors]) {
    voice.start(note.at);
    voice.stop(end);
  }
};

/** The pipes that each drawbar of an electric organ lets in: an octave below the key, then the key, and so on up. */
const DRAWBARS = [0.7, 0.8, 0.5, 0.5, 0, 0.2, 0, 0.25, 0, 0.07, 0, 0.07, 0, 0, 0, 0.1];

const organ: Maker = (context, out) => {
  const wave = timbre(context, DRAWBARS);
  return (note) => {
    const gain = context.createGain();
    const end = shape(gain.gain, note, 0.2 * (0.5 + 0.5 * note.velocity), { attack: 0.006, release: 0.05 });
    gain.connect(swell(context, note, out));
    const voice = sing(context, { ...note, midi: note.midi - 12 }, wave);
    voice.connect(gain);
    // The loudspeaker turns in its cabinet.
    tremble(context, note, [voice], { speed: 6.3, cents: 8, after: 0 }, end);
    voice.start(note.at);
    voice.stop(end);
  };
};

/** Lead, arpeggio or bass of an old console, by its wave and its touch. */
const console8 =
  (strengths: number[], peak: number, touch: Touch, cutoff: number, held: number): Maker =>
  (context, out) => {
    const wave = timbre(context, strengths);
    const tone = lowpass(context, cutoff);
    tone.connect(out);
    return (note) => {
      const heard = { ...note, length: note.length * held };
      const gain = context.createGain();
      const end = shape(gain.gain, heard, peak * (0.55 + 0.45 * note.velocity), touch);
      const voice = sing(context, note, wave);
      voice.connect(gain).connect(swell(context, note, tone));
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
    voice.connect(gain).connect(swell(context, note, out));
    voice.start(note.at);
    voice.stop(end);
  };
};

// ─── Drums ───────────────────────────────────────────────────────────────

const SEATS: Record<number, number> = { [DRUMS.low]: 0, [DRUMS.bright]: 0.06, [DRUMS.grain]: 0.32, [DRUMS.wood]: -0.34, [CYMBAL]: -0.12 };

const kits = new Map<string, ReturnType<typeof beatKit>>();

const drums =
  (id: KitId): Maker =>
  (context, out) => {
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
      const tap = level(context, note.velocity ** 1.5, skin.seat);
      if (note.stroke?.technique === "mute") {
        tone.frequency.value = 1050;
        tap.gain.setTargetAtTime(0, note.at + 0.033, 0.013);
      }
      if (note.stroke) source.detune.value = note.stroke.alternate ? 13 : -9;
      source.connect(tone).connect(tap);
      source.start(note.at);
    };
  };

// ─── The band ────────────────────────────────────────────────────────────

/** Additive models. The body resonances stay fixed as the played pitch moves.
 * Odd partials dominate the clarinet register. Brass opens with the attack. */
function model(formants: number[], strength: number[], attack: number, release: number): Maker {
  return (context, out) => {
    const wave = timbre(context, strength);
    const body = context.createGain();
    let to: AudioNode = body;
    for (const hz of formants) {
      const resonance = context.createBiquadFilter();
      resonance.type = "peaking";
      resonance.frequency.value = hz;
      resonance.Q.value = 2.4;
      resonance.gain.value = 4.5;
      to.connect(resonance);
      to = resonance;
    }
    to.connect(out);
    return (note) => {
      const osc = sing(context, note, wave);
      const gain = context.createGain();
      const end = shape(gain.gain, note, 0.115 * note.velocity ** 1.28, { attack, release });
      inflect(context, note, osc.detune, end);
      const tone = lowpass(context, 900);
      tone.frequency.setTargetAtTime(note.stroke?.technique === "mute" ? 650 : 1000 + 6500 * note.velocity ** 2, note.at, attack * 0.55);
      osc
        .connect(tone)
        .connect(gain)
        .connect(swell(context, note, body));
      osc.start(note.at);
      osc.stop(end);
    };
  };
}

const VOICES: Record<VoiceId, { recording?: RecordingId; make: Maker }> = {
  viola: {
    make: model(
      [430, 1550, 2450],
      SAW.map((v, i) => v * (i === 1 ? 1.6 : 1.2)),
      0.055,
      0.25
    )
  },
  oboe: { make: model([1030, 1730, 2960], [0.43, 0.63, 0.58, 0.4, 0.24, 0.27, 0.15, 0.11, 0.09, 0.04], 0.026, 0.14) },
  clarinet: { make: model([420, 1390], [0.95, 0.065, 0.48, 0.04, 0.25, 0.045, 0.13, 0.03, 0.075, 0.01, 0.036], 0.037, 0.16) },
  bassoon: { make: model([495, 1230], [0.55, 0.72, 0.47, 0.37, 0.26, 0.14, 0.11, 0.09, 0.06, 0.05, 0.04], 0.044, 0.22) },
  trombone: { make: model([530, 850, 2110], [0.76, 0.52, 0.35, 0.28, 0.17, 0.12, 0.09, 0.06, 0.055, 0.04, 0.035, 0.02], 0.067, 0.21) },
  piano: { recording: "piano", make: recorded({ attack: 0.001, release: 0.45, dark: 1000, bright: 11000 }) },
  harp: { recording: "harp", make: recorded({ attack: 0.001, release: 1.3, dark: 1900, bright: 14000 }) },
  guitar: { recording: "guitar", make: recorded({ attack: 0.001, release: 0.4, dark: 1500, bright: 11000 }) },
  bells: { recording: "bells", make: recorded({ attack: 0.001, release: 0.9, dark: 2500, bright: 12000 }) },
  bass: { recording: "bass", make: recorded({ attack: 0.003, release: 0.12, dark: 450, bright: 2800 }) },
  flute: { recording: "flute", make: recorded({ attack: 0.03, release: 0.16, skip: 0.015, dark: 2600, bright: 14000 }) },
  violin: { recording: "violin", make: bowed(6, { attack: 0.045, release: 0.24, skip: 0.02, dark: 2200, bright: 11000 }) },
  cello: { recording: "cello", make: bowed(2.1, { attack: 0.04, release: 0.3, skip: 0.035, dark: 1300, bright: 7500 }) },
  horn: { recording: "horn", make: recorded({ attack: 0.035, release: 0.28, skip: 0.04, dark: 700, bright: 6500 }) },
  strings: { recording: "violin", make: ensemble(VIOLINS, { attack: 0.26, release: 0.7 }) },
  brass: { recording: "trumpet", make: ensemble(TRUMPETS, { attack: 0.014, release: 0.14, dark: 1400, bright: 8500 }) },
  saloon: { recording: "piano", make: ensemble(WORN, { attack: 0.001, release: 0.4, dark: 1500, bright: 10000 }) },
  electric: { recording: "electric", make: recorded({ attack: 0.001, release: 0.1, dark: 1500, bright: 9000, bends: true }) },
  drive: { recording: "electric", make: overdriven(recorded({ attack: 0.001, release: 0.12, dark: 3000, bright: 9000, bends: true })) },
  muted: { recording: "electric", make: recorded({ attack: 0.001, release: 0.05, dark: 1800, bright: 9000 }) },
  upright: { recording: "bass", make: recorded({ attack: 0.004, release: 0.1, dark: 260, bright: 1500, sink: { to: 0.2, in: 0.45 } }) },
  funkbass: { recording: "bass", make: recorded({ attack: 0.002, release: 0.06, dark: 900, bright: 5000 }) },
  sax: { recording: "sax", make: recorded({ attack: 0.02, release: 0.12, skip: 0.02, dark: 1100, bright: 9000, bends: true }) },
  trumpet: { recording: "trumpet", make: recorded({ attack: 0.012, release: 0.1, skip: 0.01, dark: 1200, bright: 10000, bends: true }) },
  reeds: { recording: "reeds", make: recorded({ attack: 0.02, release: 0.09, skip: 0.05, dark: 1400, bright: 9000, bends: true }) },
  harpsichord: { make: harpsichord },
  epiano: { make: epiano },
  organ: { make: organ },
  bows: { recording: "violin", make: recorded({ attack: 0.008, release: 0.14, dark: 2000, bright: 10000, skip: 0.03, longest: 0.13 }) },
  mist: { make: mist },
  choir: { make: choir },
  musicbox: { make: musicbox },
  ocarina: { make: ocarina },
  sub: { make: sub },
  chip: { make: console8(pulse(0.25), 0.2, { attack: 0.002, release: 0.04, sink: { to: 0.5, in: 0.09 } }, 6500, 0.92) },
  chipbass: {
    make: console8(
      TRIANGLE.map((value, index) => value + pulse(0.5)[index] * 0.12),
      0.5,
      { attack: 0.002, release: 0.03 },
      3500,
      0.86
    )
  },
  ...(Object.fromEntries(KITS.map((id) => [id, { make: drums(id) }])) as Record<KitId, { make: Maker }>)
};

/** The recording a voice is made from, if any: the credits must name it, whatever it has been turned into. */
export const recordingOf = (voice: VoiceId): RecordingId | undefined => VOICES[voice].recording;

/** Prepares an instrument that plays into `out`, once its recordings have arrived. */
export async function createInstrument(context: BaseAudioContext, voice: VoiceId, out: AudioNode): Promise<Play> {
  const { recording, make } = VOICES[voice];
  const samples = recording ? await recordings(recording) : [];
  const play = make(context, out, samples);
  let pluck: Play | undefined;
  return (note) => {
    const t = note.stroke?.technique;
    if (t === "pizzicato") {
      // Excite a short plucked string instead of cutting a bowed sample short.
      pluck ??= recorded({ attack: 0.002, release: 0.15, dark: 1200, bright: 5200, sink: { to: 0.035, in: 0.14 } })(context, out, strings(context, 32, 96));
      pluck({ ...note, length: Math.min(0.66, note.length), stroke: undefined });
    } else if (t === "tremolo" || t === "roll") {
      const hits = Math.max(2, Math.round(note.length * (t === "roll" ? 15 : 10)));
      const gap = note.length / hits;
      for (let i = 0; i < hits; i++)
        play({
          ...note,
          at: note.at + i * gap,
          length: gap * 0.89,
          velocity: note.velocity * (i % 2 ? 0.63 : 0.84),
          stroke: { ...note.stroke!, alternate: !!(i % 2), linked: false }
        });
    } else play(note);
  };
}
