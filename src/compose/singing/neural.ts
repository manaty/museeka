import { bands, predict } from "./network";
import type { Singing } from "./score";

const TAU = 2 * Math.PI;
const N = 512,
  HOP = N / 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const cos = Float64Array.from({ length: N }, (_, i) => Math.cos((TAU * i) / N));
const sin = Float64Array.from({ length: N }, (_, i) => Math.sin((TAU * i) / N));
const window = Float64Array.from({ length: N }, (_, i) => Math.sin((Math.PI * i) / N));
const reversed = Uint16Array.from({ length: N }, (_, i) => {
  let j = 0;
  for (let k = 1; k < N; k *= 2) {
    j = 2 * j + (i & 1);
    i >>= 1;
  }
  return j;
});

// The analysis and synthesis windows overlap at half a frame. Their squared
// gains sum to one. Apply the spectrum to both halves of the conjugate pair.
function fft(re: Float64Array, im: Float64Array, inverse: boolean) {
  for (let i = 0; i < N; i++) {
    const j = reversed[i];
    if (i < j) {
      const r = re[i],
        v = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = r;
      im[j] = v;
    }
  }
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2,
      stride = N / size;
    for (let base = 0; base < N; base += size) {
      for (let i = base, k = 0; i < base + half; i++, k += stride) {
        const j = i + half,
          c = cos[k],
          s = inverse ? sin[k] : -sin[k];
        const a = c * re[j] - s * im[j],
          b = c * im[j] + s * re[j];
        re[j] = re[i] - a;
        im[j] = im[i] - b;
        re[i] += a;
        im[i] += b;
      }
    }
  }
}

function spectrum(s: Singing, duration: number, t: number) {
  const { onset, vowel, coda } = s.syllable;
  const lead = onset.slice(-3),
    tail = coda.slice(0, 3);
  const phones = lead + vowel + tail;
  const span = Math.min(0.085, (0.49 * duration) / Math.max(1, lead.length + tail.length));
  const first = span * lead.length,
    last = duration - span * tail.length;
  let i = lead.length,
    progress = 0.5;
  if (t < first) {
    i = Math.floor(t / span);
    progress = t / span - i;
  } else if (t >= last && tail) {
    const pos = Math.min(tail.length - 0.001, (t - last) / span);
    i += 1 + Math.floor(pos);
    progress = pos % 1;
  } else {
    // Stretch the stable vowel, keeping transitions close to the consonants.
    const edge = Math.min(0.085, (last - first) / 2);
    progress = 0.5 + 0.5 * (clamp((t - first) / edge) - clamp((last - t) / edge));
  }
  const envelope = predict(phones[i], phones[i - 1] ?? s.before ?? "", phones[i + 1] ?? s.after ?? "", progress);
  const periodic = clamp(envelope[bands.length]);
  for (let k = 0; k < bands.length; k++) {
    envelope[k] = 10 ** (Math.min(30, envelope[k]) / 20);
  }
  return { envelope, voicing: i === lead.length ? 0.85 + 0.14 * periodic : clamp((periodic - 0.23) * 1.45) };
}

// Resample the inferred spectral envelope, independently of the note's pitch.
function colour(re: Float64Array, im: Float64Array, env: Float32Array, step: number) {
  let b = 1;
  for (let k = 1; k < HOP; k++) {
    const hz = k * step;
    while (b < bands.length - 1 && bands[b] < hz) b++;
    const ratio = clamp((hz - bands[b - 1]) / (bands[b] - bands[b - 1]));
    const amp = (env[b - 1] + (env[b] - env[b - 1]) * ratio) * clamp((10000 - hz) / 900);
    re[k] *= amp;
    im[k] *= amp;
    re[N - k] = re[k];
    im[N - k] = -im[k];
  }
  re[0] = im[0] = re[HOP] = im[HOP] = 0;
}

/** Local neural source-filter synthesis. The score sets the period, the acoustic
 * network sets the evolving filter and voicing. All singers share the phoneme
 * predictions but have independent excitation, onset, vibrato and tract scales. */
export function neuralSamples(s: Singing, seconds: number, rate: number) {
  const frames = Math.max(1, Math.ceil(rate * seconds));
  const samples = new Float32Array(frames);
  const duration = Math.max(1 / rate, (s.breath ? 0.8 : s.linked ? 1 : 0.974) * seconds);
  const n = Math.max(1, Math.round(rate * duration));
  const f0 = 440 * 2 ** ((s.midi - 69) / 12);
  // The nucleus of a held note is stationary. Reuse that prediction for the sustain.
  const midpoint = spectrum(s, duration, duration / 2);
  const filters = Array.from({ length: Math.ceil(n / HOP) + 1 }, (_, j) => {
    const time = Math.min(duration, (j * HOP) / rate);
    return time > 0.34 && duration - time > 0.34 ? midpoint : spectrum(s, duration, time);
  });
  const re = new Float64Array(N),
    im = new Float64Array(N);
  const excitation = new Float32Array(n + N * 2);
  const tract = [1.05, 0.975, 0.88, 0.8][s.desk] * 2 ** (((s.colour ?? 0.5) - 0.5) * 0.5);
  for (let member = 0; member < s.count; member++) {
    let seed = (1 + member * 8791 + s.desk * 719 + s.at * 131 + s.midi * 17) | 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      return seed / 2147483648;
    }
    const offset = Math.floor(rate * Math.min(0.018, duration * 0.08) * s.spread * (1 + random()) * 0.5);
    const tune = f0 * 2 ** ((random() * s.spread * 14) / 1200);
    const scale = tract * (1 + 0.04 * random() * s.spread);
    const speed = 5.2 + 0.52 * random(),
      delay = 0.1 + 0.04 * random(),
      angle = random() * Math.PI;
    let phase = 0.5 + 0.46 * random(),
      carry = 0;
    for (let j = 0; j < excitation.length; j++) {
      const t = (j - HOP) / rate;
      const pos = Math.max(0, t);
      const tremolo = Math.sin(t * TAU * speed + angle) * s.vibrato * clamp((pos - delay) / 0.21);
      const glide = 1 - clamp(pos / Math.min(0.085, duration * 0.3));
      const slide = s.from === undefined ? -0.22 : s.from - s.midi;
      const hz = tune * 2 ** ((slide * glide * glide + 0.46 * tremolo + 0.018 * Math.sin(17 * t + angle)) / 12);
      const inc = hz / rate;
      phase += inc;
      let pulse = carry;
      carry = 0;
      if (phase >= 1) {
        phase -= 1;
        const root = Math.sqrt(inc);
        pulse += phase / inc / root;
        carry = (1 - phase / inc) / root;
      }
      const posFrame = Math.min(filters.length - 1, (pos * rate) / HOP);
      const frame = Math.floor(posFrame);
      const voiced =
        filters[frame].voicing +
        ((filters[frame + 1]?.voicing ?? filters[frame].voicing) - filters[frame].voicing) * (posFrame - frame);
      const noise = 0.015 + 0.24 * s.air + 0.72 * (1 - voiced);
      excitation[j] = (pulse - Math.sqrt(inc)) * voiced + random() * 1.73 * noise;
    }
    for (let j = 0; j < filters.length; j++) {
      const center = j * HOP;
      im.fill(0);
      for (let k = 0; k < N; k++) re[k] = excitation[center + k] * window[k];
      fft(re, im, false);
      colour(re, im, filters[j].envelope, rate / (N * scale));
      fft(re, im, true);
      for (let k = 0; k < N; k++) {
        const at = center + k - HOP + offset;
        if (at >= 0 && at < n) samples[at] += (re[k] * window[k]) / N;
      }
    }
  }
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const fade =
      clamp(t / (s.from === undefined ? 0.017 : 0.005)) * clamp((duration - t) / (s.linked ? 0.008 : 0.036));
    samples[i] *= fade * (0.92 + 0.08 * Math.sin((Math.PI * t) / duration));
    energy += samples[i] * samples[i];
  }
  const gain = (0.088 * s.level) / Math.max(0.04, Math.sqrt(energy / frames));
  for (let i = 0; i < n; i++) samples[i] = 0.62 * Math.tanh((samples[i] * gain) / 0.62);
  if (s.breath) {
    let prev = 0;
    for (let i = n; i < frames; i++) {
      const air = Math.sin(i * i * 12.9898) * 0.016 * s.level;
      samples[i] = (air - prev) * Math.sin((Math.PI * (i - n)) / (frames - n));
      prev = air;
    }
  }
  return samples;
}
