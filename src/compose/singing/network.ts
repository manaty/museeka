import model from "./acoustic.json" with { type: "json" };

// See scripts/voice for the training procedure and SIWIS attribution. The network
// predicts 64 spectral levels in dB and a periodicity for a point within a phone.
export const bands = model.bands;
const { phones } = model;
const aliases: Record<string, string> = {
  ɡ: "g",
  r: "ʁ",
  ɹ: "ʁ",
  ð: "v",
  θ: "f",
  ŋ: "n",
  h: "f",
  ɪ: "i",
  ʊ: "u",
  æ: "a"
};
function index(phone: string) {
  return phones.indexOf(aliases[phone] ?? phone);
}

const layers = model.layers.map(({ weights, step, bias }) => {
  const data = atob(weights);
  const decoded = new Float32Array(data.length);
  for (let i = 0; i < data.length; i++) decoded[i] = ((data.charCodeAt(i) << 24) >> 24) * step[i % step.length];
  return { weights: decoded, bias: new Float32Array(bias) };
});

export function predict(phone: string, before: string, after: string, t: number): Float32Array {
  const width = phones.length;
  const x = new Float32Array(width * 3 + 3);
  const center = index(phone),
    prev = index(before),
    next = index(after);
  x[center < 0 ? phones.indexOf("ə") : center] = 1;
  if (before && prev >= 0) x[width + prev] = (1 - t) ** 2;
  if (after && next >= 0) x[width * 2 + next] = t * t;
  x[3 * width] = 2 * t - 1;
  x[3 * width + 1] = (1 - t) ** 3;
  x[3 * width + 2] = t ** 3;
  let input = x;
  for (const [layer, { weights, bias }] of layers.entries()) {
    const output = bias.slice();
    for (let i = 0; i < input.length; i++) {
      const v = input[i];
      if (v === 0) continue;
      const start = i * output.length;
      for (let j = 0; j < output.length; j++) output[j] += v * weights[start + j];
    }
    if (layer < layers.length - 1) for (let j = 0; j < output.length; j++) output[j] = Math.tanh(output[j]);
    input = output;
  }
  return input;
}
