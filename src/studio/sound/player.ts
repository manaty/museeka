import { RATE, encodeSample, variations, type Recipe } from "../../sound/recipe";

type Note = { source: AudioBufferSourceNode; gain: GainNode; ratio: number; note: number };

export class Player {
  private context?: AudioContext;
  private voices = new Set<Note>();
  private take?: Float32Array;
  private buffer?: AudioBuffer;
  private offset = () => 0;

  private audio() {
    const context = (this.context ??= new AudioContext());
    if (context.state === "suspended") void context.resume();
    return context;
  }

  async sample(file: File) {
    if (file.size > 12_000_000) throw new Error("Size");
    const offline = new OfflineAudioContext(1, 1, RATE);
    const audio = await offline.decodeAudioData(await file.arrayBuffer());
    if (audio.length > RATE * 5 || audio.length < 2) throw new Error("Duration");
    const mono = new Float32Array(audio.length);
    for (let i = 0; i < audio.numberOfChannels; i++) {
      const samples = audio.getChannelData(i);
      for (let j = 0; j < mono.length; j++) mono[j] += samples[j] / audio.numberOfChannels;
    }
    return { pcm: encodeSample(mono), seconds: Math.max(0.1, audio.duration) };
  }

  play(recipe: Recipe, data: Float32Array, note: number, level: number, rate: number, ended: () => void) {
    const ctx = this.audio();
    if (recipe.mode === "loop") this.stop();
    if (this.voices.size >= 12) this.release([...this.voices][0]);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    if (this.take !== data || !this.buffer) {
      this.buffer = ctx.createBuffer(1, data.length, RATE);
      this.buffer.getChannelData(0).set(data);
      this.take = data;
      this.offset = variations(recipe);
    }
    source.buffer = this.buffer;
    source.loop = recipe.mode === "loop";
    const ratio = 2 ** ((note - 60 + this.offset()) / 12);
    source.playbackRate.value = ratio * rate;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.004);
    source.connect(gain).connect(ctx.destination);
    const voice = { source, gain, ratio, note };
    this.voices.add(voice);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.voices.delete(voice);
      if (!this.voices.size) ended();
    };
    source.start();
  }

  control(level: number, rate: number) {
    for (const v of this.voices) {
      const now = v.source.context.currentTime;
      v.gain.gain.setTargetAtTime(level, now, 0.015);
      v.source.playbackRate.setTargetAtTime(v.ratio * rate, now, 0.015);
    }
  }

  private release(v: Note) {
    const now = v.source.context.currentTime;
    v.gain.gain.cancelAndHoldAtTime(now);
    v.gain.gain.setTargetAtTime(0, now, 0.008);
    v.source.stop(now + 0.06);
    this.voices.delete(v);
  }

  stop(note?: number) {
    for (const v of this.voices) if (note === undefined || v.note === note) this.release(v);
  }

  dispose() {
    this.stop();
    void this.context?.close();
  }
}
