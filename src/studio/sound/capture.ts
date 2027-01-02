import { encodeSample, layer, RATE, type Recipe } from "../../sound/recipe";
import { createInstrument } from "../../compose/sound/instruments";
import { Band } from "../../compose/sound/band";
import type { Programme } from "../../compose/sound/player";
import { stepSeconds } from "../../compose/rhythm";
import { applyProfile, neutral, type Technique } from "../../compose/expression";
import { CHOICES, type VoiceId } from "../../compose/voices";

import { words } from "../compose/words";
import { techniques } from "../compose/interpret";

async function capture(context: OfflineAudioContext, name: string, shot: boolean): Promise<Recipe> {
  const samples = (await context.startRendering()).getChannelData(0);
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  if (!(peak > 0.00001)) throw new Error("Silent recording");
  for (let i = 0; i < samples.length; i++) samples[i] *= 0.94 / peak;
  return {
    name: name.slice(0, 80),
    format: "museeka/1",
    category: shot ? "impact" : "instrument",
    mode: shot ? "shot" : "instrument",
    seconds: samples.length / RATE,
    seed: 17,
    cutoff: 20000,
    echo: 0,
    variation: 0,
    layers: [{ ...layer("sample", 261.63, 1, 0, 0.5, 0), pcm: encodeSample(samples) }]
  };
}

/** Bake the actual composer voice into one editable, portable sample layer. */
export async function takeVoice(voice: VoiceId, technique: Technique, midi: number) {
  const kit = CHOICES.drums.includes(voice);
  const duration = kit ? 1.45 : 2.4;
  const context = new OfflineAudioContext(1, Math.round(RATE * duration), RATE);
  const play = await createInstrument(context, voice, context.destination);
  const part = {
    id: kit ? ("drums" as const) : ("melody" as const),
    voice,
    on: true,
    volume: 1,
    profile: { ...neutral, technique }
  };
  const [note] = applyProfile(part, [{ at: 0, length: 8, midi, velocity: 0.82, nudge: 0, part: part.id }], 8);
  play({ ...note, length: note.length * (kit ? 0.08 : 0.22) });
  const title = words.tide.voices[voice];
  return capture(context, technique === "auto" ? title : title + " · " + techniques[technique], kit);
}

export async function takePhrase({ piece, performance }: Programme) {
  const step = stepSeconds(piece.meter, piece.tempo);
  const seconds = performance.length * step;
  if (seconds > 5) throw new Error("Phrase longer than five seconds");
  const context = new OfflineAudioContext(1, Math.round(RATE * Math.min(5, seconds + 0.4)), RATE);
  const band = new Band(context, context.destination);
  await band.prepare(piece, performance);
  for (const s of performance.sounds) band.play(s, s.at * step, step);
  for (const n of performance.vocals ?? []) band.singers.play(n, n.at * step, step);
  const take = await capture(context, piece.name.trim() || "Museeka", true);
  return { ...take, category: "instrument" as const };
}
