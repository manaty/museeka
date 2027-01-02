/** Times are relative to the selected audio, including any opening silence. */
export type VocalNote = { start: number; end: number; midi: number; strength: number };
export const VOCAL_RATE = 44100;
export const VOICE_SECONDS = 120;

// YIN on low-pass filtered 11.025 kHz audio. One estimate every 10 ms.
const RATE = VOCAL_RATE / 4;
const MIN = 10;
const MAX = 172;
const HOP = 110;
const WIDTH = 256;
const rms = (sum: number, size: number) => Math.sqrt(sum / Math.max(1, size));
const strength = (energy: number) => Math.min(1, 0.25 + 1.6 * Math.sqrt(energy));

function pitch(audio: Float32Array, at: number, diff: Float64Array): number {
  let sum = 0;
  for (let lag = 1; lag <= MAX; lag++) {
    let error = 0;
    for (let i = at; i < at + WIDTH; i++) error += (audio[i] - audio[i + lag]) ** 2;
    sum += error;
    diff[lag] = sum ? (lag * error) / sum : 1;
    const k = lag - 1;
    if (k < MIN || diff[k] > 0.19 || diff[lag] < diff[k]) continue;
    const curve = diff[k - 1] - 2 * diff[k] + diff[k + 1];
    const period = k + (curve > 0 ? (diff[k - 1] - diff[k + 1]) / (2 * curve) : 0);
    return 69 + 12 * Math.log2(RATE / (440 * period));
  }
  return 0;
}

export function vocalNotes(input: Float32Array): VocalNote[] {
  const audio = new Float32Array(Math.floor(input.length / 4));
  for (let i = 0; i < audio.length; i++) {
    const j = 4 * i;
    audio[i] = (input[j] + input[j + 1] + input[j + 2] + input[j + 3]) / 4;
  }
  const diff = new Float64Array(MAX + 1);
  const frames: { pitch: number; energy: number }[] = [];
  for (let at = 0; at + WIDTH + MAX <= audio.length; at += HOP) {
    let sum = 0;
    for (let i = at; i < at + WIDTH; i++) sum += audio[i] ** 2;
    const energy = rms(sum, WIDTH);
    frames.push({ pitch: energy > 0.003 ? pitch(audio, at, diff) : 0, energy });
  }
  // Median smoothing bridges brief unvoiced frames. Hysteresis keeps a vibrato
  // crossing a semitone boundary from becoming a series of repeated attacks.
  const notes: VocalNote[] = [];
  let first = 0,
    midi = 0,
    loudness = 0;
  for (let i = 0; i <= frames.length; i++) {
    const window = frames
      .slice(Math.max(0, i - 2), i + 3)
      .map((f) => f.pitch)
      .sort((a, b) => a - b);
    const value = i === frames.length ? 0 : window[Math.floor(window.length / 2)];
    const next = Math.abs(value - midi) < 0.77 ? midi : Math.round(value);
    if (next !== midi) {
      if (midi >= 32 && midi <= 88 && i - first >= 7) {
        notes.push({
          start: (first * HOP) / RATE,
          end: (i * HOP) / RATE,
          midi,
          strength: strength(loudness / (i - first))
        });
      }
      first = i;
      midi = next;
      loudness = 0;
    }
    loudness += frames[i]?.energy ?? 0;
  }
  return notes;
}

/** Split long phrases near quiet frames to bound the attention matrix of SOME. */
export function phrases(audio: Float32Array): [number, number][] {
  const spans: [number, number][] = [];
  const step = 441;
  let from = 0;
  while (audio.length - from > VOCAL_RATE * 15) {
    let best = Infinity,
      end = from + VOCAL_RATE * 12;
    for (let i = from + VOCAL_RATE * 14; i >= from + VOCAL_RATE * 9; i -= step) {
      let sum = 0;
      for (let j = i - step; j < i + step; j++) sum += audio[j] ** 2;
      if (sum < best) [best, end] = [sum, i];
    }
    spans.push([from, end]);
    from = end;
  }
  if (from < audio.length) spans.push([from, audio.length]);
  return spans;
}

export function someNotes(
  samples: Float32Array,
  offset: number,
  pitch: ArrayLike<number>,
  rest: ArrayLike<number>,
  duration: ArrayLike<number>
): VocalNote[] {
  const notes: VocalNote[] = [];
  let time = 0;
  for (let i = 0; i < pitch.length; i++) {
    const start = time;
    time = Math.min(samples.length / VOCAL_RATE, time + duration[i]);
    const midi = Math.round(pitch[i]);
    if (rest[i] || !(midi >= 32 && midi <= 88 && time > start)) continue;
    let sum = 0;
    const a = Math.round(start * VOCAL_RATE),
      b = Math.round(time * VOCAL_RATE);
    for (let j = a; j < b; j++) sum += samples[j] ** 2;
    const energy = rms(sum, b - a);
    if (energy > 0.002) notes.push({ start: start + offset, end: time + offset, midi, strength: strength(energy) });
  }
  return notes;
}

/** A starting brightness for the neural filter, based on high-frequency energy.
 * This single control does not identify a singer or encode their voice. */
export function vocalColour(samples: Float32Array) {
  let energy = 0,
    high = 0;
  for (let i = 1; i < samples.length; i++) {
    energy += samples[i] ** 2;
    high += (samples[i] - samples[i - 1]) ** 2;
  }
  const brightness = energy ? Math.sqrt(high / energy) : 0.14;
  return Math.round(Math.max(0.2, Math.min(0.8, 0.5 + 2 * (brightness - 0.14))) * 100) / 100;
}
