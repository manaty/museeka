/**
 * Plays a game kit from the Museeka Studio, https://museeka.com/studio/
 *
 * Every layer starts together and turns for ever. The game says how intense it is, and layers come in
 * one after the other.
 *
 *   import { MuseekaMusic } from "./museeka-music.js";
 *
 *   const music = await MuseekaMusic.load("music.json");
 *   startButton.addEventListener("click", () => music.play()); // browsers wait for a click
 *   music.setIntensity(0.4); // 0 is calm, 1 plays every layer
 *   music.cue("victory"); // over the music
 */
export class MuseekaMusic {
  /** Loads a kit from the address of its `music.json`. */
  static async load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    const kit = await response.json();
    // A context at the rate of the files leaves them as they are, and the loop without a seam.
    const context = new AudioContext({ sampleRate: kit.sampleRate });
    const sound = async ({ file }) => {
      const answer = await fetch(new URL(file, response.url));
      if (!answer.ok) throw new Error(`${answer.status} ${file}`);
      return context.decodeAudioData(await answer.arrayBuffer());
    };
    const [layers, cues] = await Promise.all([kit.layers, kit.cues].map((sounds) => Promise.all(sounds.map(sound))));
    return new MuseekaMusic(context, layers, new Map(kit.cues.map(({ id }, index) => [id, cues[index]])));
  }

  constructor(context, layers, cues) {
    this.context = context;
    this.cues = cues;
    /** The volume of everything. */
    this.volume = context.createGain();
    this.volume.connect(context.destination);
    this.music = context.createGain();
    this.music.connect(this.volume);
    this.layers = layers.map((buffer, index) => {
      const fader = context.createGain();
      fader.gain.value = index ? 0 : 1;
      fader.connect(this.music);
      return { buffer, fader, source: null };
    });
    this.playing = false;
  }

  /** Starts every layer at the same moment. */
  play() {
    if (this.playing) return;
    this.playing = true;
    void this.context.resume();
    const { currentTime } = this.context;
    const at = currentTime + 0.05;
    this.music.gain.cancelScheduledValues(currentTime);
    this.music.gain.setValueAtTime(1, at);
    for (const layer of this.layers) {
      layer.source?.stop(at); // it may still be fading out
      layer.source = this.context.createBufferSource();
      layer.source.buffer = layer.buffer;
      layer.source.loop = true;
      layer.source.connect(layer.fader);
      layer.source.start(at);
    }
  }

  /** Fades out, then stops. */
  stop(seconds = 1) {
    if (!this.playing) return;
    this.playing = false;
    const { currentTime } = this.context;
    this.music.gain.cancelScheduledValues(currentTime);
    this.music.gain.setTargetAtTime(0, currentTime, seconds / 4);
    for (const { source } of this.layers) source.stop(currentTime + seconds);
  }

  /** From 0, when only the first layer is heard, to 1, when all of them are. The change takes a few seconds. */
  setIntensity(value, seconds = 2) {
    const heard = 1 + Math.min(1, Math.max(0, value)) * (this.layers.length - 1);
    const { currentTime } = this.context;
    this.layers.forEach(({ fader }, index) => {
      fader.gain.cancelScheduledValues(currentTime);
      fader.gain.setTargetAtTime(Math.min(1, Math.max(0, heard - index)), currentTime, seconds / 4);
    });
  }

  /** Plays "treasure", "victory", "defeat" or "alarm" while the music steps back. */
  cue(id) {
    const buffer = this.cues.get(id);
    if (!buffer) throw new Error(`No cue called ${id}`);
    void this.context.resume();
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.volume);
    source.start();
    if (!this.playing) return;
    const { currentTime } = this.context;
    this.music.gain.cancelScheduledValues(currentTime);
    this.music.gain.setTargetAtTime(0.25, currentTime, 0.05);
    this.music.gain.setTargetAtTime(1, currentTime + buffer.duration * 0.6, 0.8);
  }
}
