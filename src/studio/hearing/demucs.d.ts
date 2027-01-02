declare module "demucs-web" {
  import type * as Ort from "onnxruntime-web/wasm";
  export class DemucsProcessor {
    constructor(options: {
      ort: typeof Ort;
      sessionOptions: Ort.InferenceSession.SessionOptions;
      onProgress: (info: { currentSegment: number }) => void;
    });
    loadModel(buffer: ArrayBuffer): Promise<Ort.InferenceSession>;
    separate(
      left: Float32Array,
      right: Float32Array
    ): Promise<{ vocals: { left: Float32Array; right: Float32Array } }>;
  }
}
