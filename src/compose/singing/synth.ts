import { neuralSamples } from "./neural";
import type { Singing } from "./score";

export const vocalRate = 22050;
const tau = 2 * Math.PI;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Approximate targets in Hz. The tract scales independently of the sung pitch. */
const formants: Record<string, number[]> = {
  a: [780, 1250, 2590],
  ɑ: [710, 1100, 2520],
  ɛ: [570, 1810, 2530],
  e: [420, 2070, 2710],
  i: [290, 2250, 3050],
  ɔ: [560, 890, 2410],
  o: [405, 790, 2450],
  u: [320, 700, 2280],
  y: [300, 1780, 2200],
  ø: [395, 1530, 2140],
  œ: [550, 1450, 2340],
  ə: [485, 1500, 2500],
  A: [650, 1080, 2470],
  O: [460, 810, 2310],
  E: [525, 1690, 2510],
  U: [490, 1360, 2210],
  p: [260, 750, 2160],
  b: [250, 810, 2240],
  t: [290, 1820, 2920],
  d: [270, 1750, 2720],
  k: [300, 2120, 2420],
  g: [300, 1980, 2320],
  f: [330, 1050, 2290],
  v: [320, 990, 2260],
  ʃ: [340, 1740, 2480],
  ʒ: [330, 1700, 2520],
  s: [330, 1930, 3200],
  z: [330, 1900, 3140],
  m: [250, 1080, 2120],
  n: [280, 1660, 2460],
  ɲ: [280, 2080, 2590],
  ŋ: [260, 1350, 2250],
  l: [355, 1300, 2690],
  w: [280, 700, 2220],
  j: [275, 2310, 3110],
  ɥ: [290, 1770, 2350],
  ɹ: [370, 1310, 1630],
  ʁ: [440, 1180, 1960]
};
type Segment = { phone: string; begin: number; end: number; vowel: boolean };
function sequence(s: Singing, duration: number) {
  const { onset, vowel, coda } = s.syllable;
  const parts: Segment[] = [];
  const lead = onset.slice(-3),
    tail = coda.slice(0, 3);
  const span = Math.min(0.068, (duration * 0.46) / Math.max(1, lead.length + tail.length));
  let time = 0;
  const add = (phone: string, end: number, vowel = false) => {
    parts.push({ phone, begin: time, end, vowel });
    time = end;
  };
  for (const p of lead) add(p, time + span);
  add(vowel, duration - tail.length * span, true);
  for (const p of tail) add(p, time + span);
  return parts;
}

/** A pulse of glottal flow opens slowly, then shuts more sharply. Radiate its derivative
 * through damped formant resonators. The random stream is reproducible for exports. */
export function vocalSamples(s: Singing, seconds: number): Float32Array<ArrayBuffer> {
  if (s.engine === "neural") return neuralSamples(s, seconds, vocalRate);
  const frames = Math.max(1, Math.ceil(seconds * vocalRate));
  const samples = new Float32Array(frames);
  const duration = seconds * (s.breath ? 0.79 : s.linked ? 1 : 0.965);
  const segments = sequence(s, duration);
  const f0 = 440 * 2 ** ((s.midi - 69) / 12);
  const tract = [1.15, 1.075, 1, 0.93][s.desk] * 2 ** (((s.colour ?? 0.5) - 0.5) * 0.5);
  for (let member = 0; member < s.count; member++) {
    let seed = (1 + member * 8791 + s.desk * 719 + s.at * 131 + s.midi * 17) | 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return seed / 2147483648;
    };
    const offset = Math.floor(vocalRate * Math.min(0.018, duration * 0.08) * s.spread * (1 + random()) * 0.5);
    const tune = f0 * 2 ** ((random() * s.spread * 14) / 1200);
    const size = tract * (1 + 0.042 * s.spread * random());
    const rate = 5.25 + 0.54 * random(),
      delay = 0.11 + 0.045 * random(),
      vPhase = random() * Math.PI;
    const open = 0.59 + 0.14 * s.air + 0.03 * random();
    let phase = 0.5 + 0.46 * random(),
      flow = 0,
      previous = 0,
      noise = 0,
      prevNoise = 0,
      index = 0,
      amp = 0,
      voice = 0,
      hiss = 0;
    const y = new Float64Array(4),
      old = new Float64Array(4),
      b = new Float64Array(4),
      drive = new Float64Array(4);
    const radii = [83, 118, 158, 240].map((bw) => Math.exp((-Math.PI * bw) / vocalRate));
    const f = [0, 0, 0, 0];
    for (let i = 0; i < frames - offset; i++) {
      const t = i / vocalRate;
      if (t >= duration) {
        if (s.breath)
          samples[i + offset] +=
            (random() * 0.017 * Math.sin(Math.PI * clamp((t - duration) / (seconds - duration)))) / s.count;
        continue;
      }
      while (index < segments.length - 1 && t >= segments[index].end) index++;
      const seg = segments[index],
        p = seg.phone;
      const progress = (t - seg.begin) / (seg.end - seg.begin);
      const stop = "ptkbdg".includes(p);
      const noisy = "fsʃhθvzʒðʁ".includes(p);
      const unvoiced = "ptkfsʃhθ".includes(p);
      const nasal = "mnŋɲAEOU".includes(p);
      const release = "pb".includes(p) ? 0.71 : "td".includes(p) ? 0.53 : 0.44;
      const burst = stop ? Math.exp(-Math.max(0, progress - release) * 9) * Number(progress > release) : 0;
      if (i % 24 === 0) {
        const target = formants[p] ?? formants[s.syllable.vowel] ?? formants.ə;
        for (let k = 0; k < 4; k++) {
          const freq = k === 3 ? 3260 : target[k];
          const dest = k === 0 ? Math.max(freq * size, seg.vowel ? tune * 0.99 : 180) : freq * size;
          f[k] = i ? f[k] + (dest - f[k]) * 0.12 : dest;
          const r = radii[k];
          b[k] = 2 * r * Math.cos((tau * f[k]) / vocalRate);
          const a = k === 0 ? 1 : k === 1 ? 0.85 : k === 2 ? 0.53 : 0.26;
          drive[k] = 2 * (1 - r) * Math.sin((tau * f[k]) / vocalRate) * a * (nasal && k > 0 ? 0.52 : 1);
        }
      }
      const bend =
        s.from === undefined
          ? -0.23 * (1 - clamp(t / 0.055))
          : (s.from - s.midi) * (1 - clamp(t / Math.min(0.08, duration * 0.27))) ** 2;
      const tremolo = Math.sin(t * tau * rate + vPhase) * s.vibrato * clamp((t - delay) / 0.2);
      const freq = tune * 2 ** ((bend + 0.47 * tremolo + 0.014 * Math.sin(19 * t + vPhase)) / 12);
      phase = (phase + freq / vocalRate) % 1;
      const pivot = open * 0.78;
      const pulse =
        phase > open
          ? 0
          : phase < pivot
            ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / pivot)
            : 0.5 + 0.5 * Math.cos((Math.PI * (phase - pivot)) / (open - pivot));
      const raw = ((pulse - flow) * vocalRate) / freq;
      // Lip radiation and a slightly brighter closure keep front vowels distinct.
      const derivative = raw + 1.65 * (raw - previous);
      previous = raw;
      flow = pulse;
      const white = random();
      const high = white - prevNoise;
      prevNoise = white;
      noise += ("ʃʒ".includes(p) ? 0.52 : 0.26) * (white - noise);
      voice += ((unvoiced ? 0 : stop ? 0.12 : noisy ? 0.48 : nasal && !seg.vowel ? 0.6 : 1) - voice) * 0.032;
      hiss += ((noisy ? 0.13 : 0) - hiss) * 0.045;
      const source = voice * (derivative + s.air * 2.6 * white * (0.35 + pulse)) + (burst * 5 + hiss * 8) * white;
      let sample = 0;
      for (let k = 0; k < 4; k++) {
        const v = drive[k] * source + b[k] * y[k] - radii[k] * radii[k] * old[k];
        old[k] = y[k];
        y[k] = v;
        sample += v;
      }
      const friction = "sztd".includes(p)
        ? high
        : "ʃʒkg".includes(p)
          ? white - noise
          : "fvθð".includes(p)
            ? white * 0.75
            : noise;
      sample += friction * (hiss + burst * 0.28);
      const onset = clamp(t / (s.from !== undefined ? 0.007 : 0.026)),
        end = clamp((duration - t) / (s.linked ? 0.009 : 0.042));
      amp = onset * end * (0.94 + 0.06 * Math.sin((Math.PI * t) / duration) + 0.05 * tremolo);
      samples[i + offset] += amp * sample;
    }
  }
  let energy = 0;
  for (const v of samples) energy += v * v;
  const scale = (0.088 * s.level) / Math.max(0.025, Math.sqrt(energy / frames));
  for (let i = 0; i < frames; i++) samples[i] = 0.62 * Math.tanh((samples[i] * scale) / 0.62);
  return samples;
}

export class Singers {
  private readonly seats: GainNode[];
  private readonly cache = new Map<string, AudioBuffer>();
  private frames = 0;
  constructor(
    private context: BaseAudioContext,
    out: AudioNode,
    room: AudioNode
  ) {
    const send = context.createGain();
    send.gain.value = 0.29;
    send.connect(room);
    this.seats = [-0.38, 0.24, -0.18, 0.4].map((pan) => {
      const p = context.createStereoPanner();
      p.pan.value = pan;
      p.connect(out);
      p.connect(send);
      const gain = context.createGain();
      gain.connect(p);
      return gain;
    });
  }
  balance(levels: number[]) {
    this.seats.forEach((seat, d) => seat.gain.setTargetAtTime(levels[d] ?? 1, this.context.currentTime, 0.018));
  }
  play(s: Singing, at: number, step: number) {
    const seconds = s.length * step;
    const key = JSON.stringify([s, step]);
    let buffer = this.cache.get(key);
    if (!buffer) {
      const pcm = vocalSamples(s, seconds);
      buffer = this.context.createBuffer(1, pcm.length, vocalRate);
      buffer.copyToChannel(pcm, 0);
      while (this.frames + pcm.length > vocalRate * 45 && this.cache.size) {
        const first = this.cache.keys().next().value!;
        this.frames -= this.cache.get(first)!.length;
        this.cache.delete(first);
      }
      this.frames += pcm.length;
      this.cache.set(key, buffer);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.seats[s.desk]);
    source.start(at);
  }
}
