/** Times the filter crosses zero on each side: the more, the sharper it cuts. */
const CROSSINGS = 16;
/** What it lets through, as a share of what the slower rate can hold. */
const THROUGH = 0.94;
/** Places between two samples where it is worked out in advance. */
const STEPS = 64;

/**
 * Brings a sound that comes in block after block to a slower rate. What is too high for that rate is taken out first:
 * it would come back as notes nobody played.
 */
export function resampler(from: number, to: number): (block: Float32Array) => Float32Array {
  const ratio = from / to;
  const cut = Math.min(1, 1 / ratio) * THROUGH;
  const reach = Math.ceil(CROSSINGS / cut);
  const filter = Float64Array.from({ length: reach * STEPS + 2 }, (_, step) => {
    const away = Math.min(reach, step / STEPS);
    const angle = Math.PI * cut * away;
    return ((cut * (1 + Math.cos((Math.PI * away) / reach))) / 2) * (angle > 0 ? Math.sin(angle) / angle : 1);
  });
  /** The end of the last block, which the next one still needs, and where the next sample falls in it. */
  let kept = new Float32Array(reach);
  let place = reach;

  return (block) => {
    const sound = new Float32Array(kept.length + block.length);
    sound.set(kept);
    sound.set(block, kept.length);
    const slower = new Float32Array(Math.ceil(sound.length / ratio));
    let count = 0;
    for (; place + reach < sound.length; place += ratio) {
      let sum = 0;
      for (let at = Math.ceil(place - reach); at <= place + reach; at++) {
        const step = Math.abs(at - place) * STEPS;
        const before = Math.floor(step);
        sum += sound[at] * (filter[before] + (step - before) * (filter[before + 1] - filter[before]));
      }
      slower[count++] = sum;
    }
    const done = Math.floor(place) - reach;
    kept = sound.slice(done);
    place -= done;
    return slower.subarray(0, count);
  };
}
