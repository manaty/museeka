import { RATE, type Layer, type Recipe } from "./recipe";

const tau = 2 * Math.PI;

// A short excitation sets independent modes ringing. Stiffer bars have
// inharmonic modes, while a stretched string has integer partials.
function generator(l: Layer, seed: number) {
  const w = (tau * l.hz) / RATE;
  switch (l.kind) {
    case "bar":
    case "string": {
      const ratios = l.kind === "bar" ? [1, 2.76, 5.4, 8.9] : [1, 2, 3, 4, 5, 6];
      const modes = ratios
        .filter((r) => r * l.hz < RATE / 2)
        .map((r, i) => {
          const loss = l.decay ? Math.exp((-3 * (1 + i * 0.52)) / (RATE * l.decay)) : 1;
          const strength = i ? l.color / (i + 0.35) : 1;
          return { x: 0, y: -Math.sin(w * r) * strength, a: 2 * loss * Math.cos(w * r), b: loss * loss };
        });
      return () => {
        let sum = 0;
        for (const m of modes) {
          const next = m.a * m.x - m.b * m.y;
          m.y = m.x;
          m.x = next;
          sum += next;
        }
        return sum * 0.55;
      };
    }
    case "sample": {
      const pcm = l.pcm!;
      const samples = new Float32Array(pcm.length / 4);
      for (let i = 0; i < samples.length; i++) samples[i] = ((parseInt(pcm.slice(i * 4, i * 4 + 4), 16) << 16) >> 16) / 32768;
      return (i: number) => {
        const p = (i * l.hz) / 261.63;
        const j = Math.floor(p);
        return (samples[j] ?? 0) * (1 - (p - j)) + (samples[j + 1] ?? 0) * (p - j);
      };
    }
    case "noise": {
      let low = 0;
      const pole = 1 - Math.exp(-w);
      return (i: number) => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        low += pole * (seed / 2147483648 - 1 - low);
        return low * (1 + l.color * Math.sin((i * tau * 1.3) / RATE) * 0.5);
      };
    }
    case "triangle":
      return (i: number) => (2 / Math.PI) * Math.asin(Math.sin(w * i));
    case "sine":
      return (i: number) => Math.sin(w * i);
  }
}

export function render(recipe: Recipe): Float32Array {
  const n = Math.round(recipe.seconds * RATE);
  const overlap = recipe.mode === "loop" ? 960 : 0;
  const data = new Float32Array(n + overlap);
  for (const [index, l] of recipe.layers.entries()) {
    if (!l.gain) continue;
    const next = generator(l, recipe.seed + index);
    const decay = l.kind === "bar" || l.kind === "string" || !l.decay ? 1 : Math.exp(-3 / (RATE * l.decay));
    let gain = l.gain;
    for (let i = 0; i < data.length; i++) {
      data[i] += next(i) * gain * Math.min(1, i / Math.max(1, RATE * l.attack));
      gain *= decay;
    }
  }
  const pole = 1 - Math.exp((-tau * recipe.cutoff) / RATE);
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    low += pole * (data[i] - low);
    const delay = i >= 8640 ? data[i - 8640] * recipe.echo * 0.65 : 0;
    data[i] = Math.tanh(low * 0.66 + delay);
    if (!overlap) data[i] *= Math.min(1, (n - 1 - i) / 480);
  }
  for (let i = 0; i < overlap; i++) {
    const mix = i / overlap;
    data[i] = data[i + n] * (1 - mix) + data[i] * mix;
  }
  return data.slice(0, n);
}

export function wav(data: Float32Array): Blob {
  const bytes = new ArrayBuffer(44 + 2 * data.length);
  const view = new DataView(bytes);
  function tag(at: number, value: string) {
    for (const c of value) view.setUint8(at++, c.charCodeAt(0));
  }
  tag(0, "RIFF");
  view.setUint32(4, bytes.byteLength - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, data.length * 2, true);
  data.forEach((s, i) => view.setInt16(44 + 2 * i, Math.round(s * 32767), true));
  return new Blob([bytes], { type: "audio/wav" });
}
