export type CueId = "treasure" | "victory" | "defeat" | "alarm";

export class MuseekaMusic {
  /** Loads a kit from the address of its `music.json`. */
  static load(url: string | URL): Promise<MuseekaMusic>;
  readonly context: AudioContext;
  /** The volume of everything. */
  readonly volume: GainNode;
  readonly playing: boolean;
  /** Starts every layer at the same moment. */
  play(): void;
  /** Fades out, then stops. */
  stop(seconds?: number): void;
  /** From 0, when only the first layer is heard, to 1, when all of them are. The change takes a few seconds. */
  setIntensity(value: number, seconds?: number): void;
  /** Plays a signal while the music steps back. */
  cue(id: CueId): void;
}
