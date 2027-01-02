import type { Note } from "./instruments";

/** Shape a held tone independently of the initial velocity. */
export function swell(context: BaseAudioContext, note: Note, out: AudioNode) {
  const levels = note.stroke?.levels;
  if (!levels?.length) return out;
  const stage = context.createGain();
  stage.gain.setValueAtTime(1, note.at);
  for (let i = 1; i < levels.length; i++) {
    stage.gain.linearRampToValueAtTime(levels[i], note.at + (note.length * i) / (levels.length - 1));
  }
  stage.connect(out);
  return stage;
}

/** The vibrato grows after the attack. The slide starts on the preceding pitch. */
export function inflect(context: BaseAudioContext, note: Note, detune: AudioParam, end: number) {
  const s = note.stroke;
  if (!s) return;
  if (s.bend) {
    const base = detune.value;
    detune.setValueAtTime(base + s.bend * 100, note.at);
    detune.linearRampToValueAtTime(base, note.at + Math.min(0.16, note.length * 0.42));
  }
  if (s.vibrato && note.length > 0.19) {
    const lfo = context.createOscillator();
    lfo.frequency.value = s.alternate ? 5.55 : 5.22;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, note.at + 0.11);
    gain.gain.linearRampToValueAtTime(s.vibrato, note.at + Math.min(0.46, note.length * 0.9));
    lfo.connect(gain).connect(detune);
    lfo.start(note.at);
    lfo.stop(end);
  }
}
