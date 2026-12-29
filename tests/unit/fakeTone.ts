/** Stands in for Tone, which needs a real sound card: it keeps time, and writes down what it is asked to play. */

/** Seconds since the start. */
export const clock = { now: 0 };
export const played: Array<{ note: string; time: number }> = [];

class Node {
  volume = { value: 0 };
  loaded = true;
  connect = () => this;
  chain = () => this;
  toDestination = () => this;
  disconnect() {}
  dispose() {}
  triggerAttack() {}
  triggerRelease() {}
  triggerAttackRelease(notes: string | string[], _duration: number, time: number) {
    played.push(...[notes].flat().map((note) => ({ note, time })));
  }
  releaseAll() {}
}
export { Node as Analyser, Node as Gain, Node as Limiter, Node as PolySynth, Node as Reverb, Node as Synth };

export class Sampler extends Node {
  constructor(options?: { onload?: () => void }) {
    super();
    queueMicrotask(() => options?.onload?.());
  }
}

export class Recorder {
  static supported = false;
}

export const start = async () => {};
export const loaded = async () => {};
export const now = () => clock.now;
export const gainToDb = (gain: number) => gain;
export const Destination = { volume: { value: 0 } };
export const getContext = () => ({ lookAhead: 0 });
export const Frequency = (note: string) => ({ transpose: () => ({ toNote: () => note }) });
