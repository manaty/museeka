import { layersOf } from "../piece";
import { stepSeconds } from "../rhythm";
import { Band } from "./band";
import { leave, outlet, RING, type Programme } from "./player";

/** How often the parade looks for notes to hand out, in seconds. */
const EVERY = 0.1;
/** Nothing changes on the way, so notes leave long before their time: a page that is hidden, or busy, misses none. */
const AHEAD = 1.6;

type Seat = { band: Band; out: GainNode; ready: Promise<void>; tuned: boolean; error?: unknown };
type Turn = Seat & { index: number; start: number; pace: number; end: number; cursor: number };

/**
 * Plays pieces one after the other. Each has a band of its own, which tunes up while the one before is
 * playing: the next piece falls on the beat that follows the last.
 */
export class Parade {
  private context: AudioContext | null = null;
  private volume: GainNode | null = null;
  private timer: number | undefined;
  private readonly seats = new Map<number, Seat>();
  /** The pieces being heard: the last one may still ring while the next one starts. */
  private turns: Turn[] = [];
  /** The piece asked for, which may have to wait for its instruments. */
  private asked = 0;

  /** `onEnd` is told when the last piece has rung out, or what kept the parade from going on. */
  constructor(
    private readonly programmes: Programme[],
    private readonly onEnd: (error?: unknown) => void = () => {}
  ) {}

  get wanted(): boolean {
    return this.context !== null;
  }

  /** Starts from a piece, or jumps to it. The first call must come from a click or a key. */
  async play(index = 0): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext();
      this.volume = outlet(this.context);
      this.timer = window.setInterval(() => this.tick(), EVERY * 1000);
    }
    const { context } = this;
    void context.resume();
    this.asked = index;
    // A band that is already playing has notes on their way: another one takes over.
    if (this.turns.some((turn) => turn.index === index)) this.hush();
    const seat = this.seat(index);
    await seat.ready.catch((error: unknown) => {
      if (context === this.context) this.stop();
      throw error;
    });
    // Someone may have asked for another piece in the meantime, or for silence.
    if (context !== this.context || this.asked !== index) return;
    this.hush();
    this.begin(index, context.currentTime + 0.08);
    this.tick();
  }

  stop(): void {
    window.clearInterval(this.timer);
    if (this.context) leave(this.context, this.volume!);
    this.context = this.volume = null;
    this.seats.clear();
    this.turns = [];
  }

  /** The piece being heard, and its step, or null in silence. */
  position(): { index: number; step: number } | null {
    if (!this.context) return null;
    const heard = this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0);
    const turn = this.turns.filter(({ start }) => start <= heard).at(-1) ?? this.turns[0];
    if (!turn) return null;
    const { length } = this.programmes[turn.index].performance;
    return { index: turn.index, step: Math.max(0, Math.min(length, (heard - turn.start) / turn.pace)) };
  }

  /** Calls the band of a piece. It only seats those who play. */
  private seat(index: number): Seat {
    const known = this.seats.get(index);
    if (known) return known;
    const { piece, performance, focus } = this.programmes[index];
    const out = this.context!.createGain();
    out.connect(this.volume!);
    const band = new Band(this.context!, out);
    const seat: Seat = { band, out, ready: band.prepare({ ...piece, parts: layersOf(piece) }, performance, focus), tuned: false };
    seat.ready.then(
      () => (seat.tuned = true),
      (error: unknown) => (seat.error = error)
    );
    this.seats.set(index, seat);
    return seat;
  }

  private begin(index: number, start: number): void {
    const { piece, performance } = this.programmes[index];
    const pace = stepSeconds(piece.meter, piece.tempo);
    this.turns.push({ ...this.seat(index), index, start, pace, end: start + performance.length * pace, cursor: 0 });
    this.asked = index;
  }

  /** Those who play stop at once, with the notes they had on their way. */
  private hush(): void {
    for (const { index, out } of this.turns) {
      out.gain.setTargetAtTime(0, this.context!.currentTime, 0.05);
      window.setTimeout(() => out.disconnect(), RING);
      this.seats.delete(index);
    }
    this.turns = [];
  }

  private tick(): void {
    const { currentTime } = this.context!;
    for (let turn = this.turns.at(-1); turn; turn = this.turns.at(-1)) {
      const { sounds, length } = this.programmes[turn.index].performance;
      const until = Math.min(length, (currentTime + AHEAD - turn.start) / turn.pace);
      for (const sound of sounds) if (sound.at >= turn.cursor && sound.at < until) turn.band.play(sound, turn.start + sound.at * turn.pace, turn.pace);
      turn.cursor = Math.max(turn.cursor, until);
      // Calling a band keeps the page busy for a while: these notes had to leave first.
      const next = turn.index + 1 < this.programmes.length ? this.seat(turn.index + 1) : null;
      if (turn.cursor < length) break;
      if (next?.error || (!next && currentTime > turn.end + RING / 1000)) {
        this.stop();
        return this.onEnd(next?.error);
      }
      // A band that is late comes in as soon as it can.
      if (!next?.tuned) return;
      this.begin(turn.index + 1, Math.max(turn.end, currentTime + 0.08));
    }
    // Those whose last notes have rung out go home.
    while (this.turns.length > 1 && this.turns[0].end + RING / 1000 < currentTime) {
      const { index, out } = this.turns.shift()!;
      out.disconnect();
      this.seats.delete(index);
    }
  }
}
