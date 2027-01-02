import { DemucsProcessor } from "demucs-web";
import * as ort from "onnxruntime-web/wasm";
import { phrases, someNotes, vocalNotes, VOCAL_RATE, type VocalNote } from "../../hearing/vocal";

export type Task = { action: "separate" | "solo" | "some"; channels: Float32Array[]; wasm: string };
export type Answer =
  | { phase: "download" | "process"; progress: number }
  | { phase: "done"; samples: Float32Array<ArrayBuffer>; notes: VocalNote[] }
  | { phase: "error"; reason: string };

const models = {
  separate: {
    url: "https://huggingface.co/timcsy/demucs-web-onnx/resolve/92e33df61cfc9eb820272aaa62d2ef6dcf4d950d/htdemucs_embedded.onnx",
    bytes: 180534758,
    digest: "e5e425c17683f163a472462eb5f5a4ffcd11c31858d57fbd0833b012d8b88077"
  },
  some: {
    url: "https://huggingface.co/kickvn/some-onnx/resolve/77eb782f055068c9e56696207452f6c826a9ca98/some_0918_3spk_fixmel.onnx",
    bytes: 471601384,
    digest: "a8c742e153239d09fc1550c8d89866d8c1522d89fbe9735e5a0d60e7e50b9362"
  }
};
const send = (message: Answer, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(message, transfer);
const progress = (fraction: number) => send({ phase: "process", progress: Math.min(1, fraction) });

// Only the pinned model is cached. No recording or derived audio leaves the worker for the network.
async function weights(key: keyof typeof models) {
  const { url, bytes, digest } = models[key];
  const cache = await self.caches?.open("museeka-vocals-v1").catch(() => undefined);
  // Some browsers cannot cache a single 472 MB response. Small parts also avoid
  // making a second complete model copy on machines with limited memory.
  const size = 24 * 1024 * 1024;
  const parts = Array.from({ length: Math.ceil(bytes / size) }, (_, i) => `${url}?part=${i}`);
  const buffer = new Uint8Array(bytes);
  let total = 0,
    last = -1;
  function read(value: Uint8Array) {
    buffer.set(value, total);
    total += value.length;
    const percent = Math.floor((100 * total) / bytes);
    if (percent !== last) send({ phase: "download", progress: percent / 100 });
    last = percent;
  }
  if (cache) {
    for (const part of parts) {
      const response = await cache.match(part).catch(() => undefined);
      if (!response) break;
      read(new Uint8Array(await response.arrayBuffer()));
    }
  }
  const cached = total === bytes;
  if (!cached) {
    total = 0;
    const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
    if (!response.ok || !response.body) throw Error("Model unavailable");
    const reader = response.body.getReader();
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      read(value);
    }
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", buffer));
  if (total !== bytes || Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") !== digest) {
    await Promise.all(parts.map((part) => cache?.delete(part)));
    throw Error("Invalid model data");
  }
  if (!cached && cache) {
    for (const [i, part] of parts.entries()) {
      const block = buffer.subarray(i * size, (i + 1) * size);
      if (
        !(await cache.put(part, new Response(block)).then(
          () => true,
          () => false
        ))
      )
        break;
    }
  }
  progress(0);
  return buffer.buffer;
}

const options: ort.InferenceSession.SessionOptions = {
  executionProviders: ["wasm"],
  graphOptimizationLevel: "basic"
};

async function extract(left: Float32Array, right: Float32Array) {
  const parts = Math.ceil(left.length / 257985);
  const demucs = new DemucsProcessor({
    ort,
    sessionOptions: options,
    onProgress: ({ currentSegment }) => progress(currentSegment / parts)
  });
  const session = await demucs.loadModel(await weights("separate"));
  try {
    const { vocals } = await demucs.separate(left, right);
    return mix(vocals.left, vocals.right);
  } finally {
    await session.release();
  }
}

function mix(left: Float32Array, right = left) {
  const result = new Float32Array(left.length);
  for (let i = 0; i < left.length; i++) result[i] = (left[i] + right[i]) / 2;
  return result;
}

async function transcribe(samples: Float32Array) {
  const model = await weights("some");
  const session = await ort.InferenceSession.create(new Uint8Array(model), options);
  const notes: VocalNote[] = [];
  try {
    for (const [a, b] of phrases(samples)) {
      const block = samples.slice(a, b);
      const output = await session.run({ waveform: new ort.Tensor("float32", block, [1, block.length]) });
      notes.push(
        ...someNotes(
          block,
          a / VOCAL_RATE,
          output.note_midi.data as Float32Array,
          output.note_rest.data as Uint8Array,
          output.note_dur.data as Float32Array
        )
      );
      for (const tensor of Object.values(output)) tensor.dispose();
      progress(b / samples.length);
    }
    return notes;
  } finally {
    await session.release();
  }
}

self.onmessage = async ({ data: { action, channels, wasm } }: MessageEvent<Task>) => {
  try {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = { wasm };
    const [left, right = left] = channels;
    const samples = action === "separate" ? await extract(left, right) : mix(left, right);
    const notes = action === "some" ? await transcribe(samples) : vocalNotes(samples);
    send({ phase: "done", samples, notes }, [samples.buffer]);
  } catch (error) {
    send({ phase: "error", reason: String(error) });
  }
};
