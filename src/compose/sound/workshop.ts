import { inflect, swell } from "./articulation";
import type { Recipe } from "../../sound/recipe";
import { RATE, variations } from "../../sound/recipe";
import { render } from "../../sound/render";
import type { Play } from "./instruments";

/** A piece embeds its sound so moving it to another browser keeps the performance. */
export function workshopVoice(context: BaseAudioContext, out: AudioNode, recipe: Recipe): Play {
  const offset = variations(recipe);
  const take = render(recipe);
  const buffer = context.createBuffer(1, take.length, RATE);
  buffer.getChannelData(0).set(take);
  return (note) => {
    const { at, midi, velocity, length, stroke } = note;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.loop = recipe.mode === "loop";
    source.playbackRate.value = 2 ** ((midi - 60 + offset()) / 12);
    const end = at + (recipe.mode === "shot" ? buffer.duration / source.playbackRate.value : length);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(velocity * (stroke?.technique === "mute" ? 0.48 : 1), Math.min(end, at + 0.004));
    gain.gain.setTargetAtTime(0, end, 0.015);
    inflect(context, note, source.detune, end + 0.12);
    source.connect(gain).connect(swell(context, note, out));
    source.start(at);
    source.stop(end + 0.12);
  };
}
