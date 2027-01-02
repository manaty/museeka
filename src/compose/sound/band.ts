import { Singers } from "../singing/synth";
import type { Performance, Sound } from "../perform";
import type { Part, Piece } from "../piece";
import { stepSeconds } from "../rhythm";
import { PARTS, type PartId, type VoiceId } from "../voices";
import { createInstrument, type Play } from "./instruments";
import { workshopVoice } from "./workshop";
import { hall } from "./space";

const gainOf = (decibels: number) => 10 ** (decibels / 20);

/** Where each part stands in the mix: how loud, on which side, and the lowest pitch it needs. */
const PLACES: Record<PartId, { level: number; pan: number; floor: number }> = {
  melody: { level: 0, pan: 0, floor: 120 },
  counter: { level: -2.5, pan: 0.28, floor: 110 },
  cascade: { level: -7, pan: -0.22, floor: 90 },
  pad: { level: -8, pan: 0, floor: 140 },
  bass: { level: -5, pan: 0, floor: 34 },
  drums: { level: -5, pan: 0, floor: 30 }
};

/**
 * Decibels that bring every voice to the same loudness, then how much of it goes to the hall and to
 * the echo.
 */
const VOICES: Record<VoiceId, [trim: number, hall: number, echo: number]> = {
  viola: [2, 0.36, 0.04], oboe: [0, 0.27, 0], clarinet: [1, 0.35, 0], bassoon: [2, 0.24, 0], trombone: [1, 0.32, 0],
  mist: [-2, 0.4, 0],
  strings: [-1.5, 0.42, 0],
  choir: [1, 0.5, 0],
  horn: [4, 0.4, 0],
  piano: [7, 0.26, 0.05],
  guitar: [8, 0.22, 0.04],
  harp: [8, 0.38, 0.08],
  musicbox: [-6.5, 0.42, 0.2],
  bells: [8, 0.34, 0.12],
  bows: [11, 0.3, 0],
  flute: [3, 0.36, 0.1],
  ocarina: [-7, 0.34, 0.12],
  violin: [3, 0.36, 0.05],
  cello: [5, 0.34, 0],
  bass: [5.5, 0.03, 0],
  sub: [-3, 0.02, 0],
  chip: [5, 0.1, 0.14],
  chipbass: [-8, 0, 0],
  soft: [0, 0.2, 0],
  hands: [2.5, 0.16, 0],
  taiko: [-2, 0.32, 0],
  kit: [1.5, 0.12, 0],
  retro: [3, 0.03, 0],
  harpsichord: [4.5, 0.3, 0],
  saloon: [8, 0.2, 0.03],
  epiano: [-1, 0.2, 0.08],
  organ: [-3, 0.18, 0],
  reeds: [3.5, 0.24, 0.08],
  electric: [7.5, 0.16, 0.05],
  drive: [-1.5, 0.16, 0.05],
  muted: [8.5, 0.12, 0.04],
  upright: [9.5, 0.08, 0],
  funkbass: [6.5, 0.03, 0],
  sax: [2.5, 0.28, 0.05],
  trumpet: [3.5, 0.3, 0.05],
  brass: [2, 0.26, 0],
  bell: [1, 0.16, 0],
  jazz: [2.5, 0.16, 0],
  club: [-1, 0.05, 0]
};

type Channel = {
  fader: GainNode;
  hall: GainNode;
  echo: GainNode;
  voice?: VoiceId;
  recipe?: Part["recipe"];
  /** Settles once that voice can play. */
  ready?: Promise<void>;
  play?: Play;
};

/** Seconds a fader takes to move: at once, it would click. */
const GLIDE = 0.06;

/** The players of a piece, the hall they sit in, and the faders between them and the listener. */
export class Band {
  readonly singers: Singers;
  private readonly channels: Map<PartId, Channel>;
  private readonly echoes: DelayNode[];

  constructor(
    private readonly context: BaseAudioContext,
    destination: AudioNode
  ) {
    // Recordings made up close lack the air of a room: a little more treble gives it back.
    const out = context.createBiquadFilter();
    out.type = "highshelf";
    out.frequency.value = 4000;
    out.gain.value = 4;
    out.connect(destination);
    const room = context.createConvolver();
    room.normalize = false;
    const walls = hall(context.sampleRate);
    const answer = context.createBuffer(2, walls[0].length, context.sampleRate);
    walls.forEach((wall, ear) => answer.copyToChannel(wall, ear));
    room.buffer = answer;
    room.connect(out);
    this.singers = new Singers(context, out, room);
    const echo = this.pingPong(out, room);
    this.echoes = echo.delays;
    this.channels = new Map(PARTS.map((id) => [id, this.channel(id, out, room, echo.input)]));
  }

  private gain(value: number, ...outs: AudioNode[]): GainNode {
    const node = this.context.createGain();
    node.gain.value = value;
    for (const out of outs) node.connect(out);
    return node;
  }

  private channel(id: PartId, out: AudioNode, room: AudioNode, echo: AudioNode): Channel {
    const { level, pan, floor } = PLACES[id];
    const sends = { hall: this.gain(0, room), echo: this.gain(0, echo) };
    const seat = this.context.createStereoPanner();
    seat.pan.value = pan;
    for (const to of [out, sends.hall, sends.echo]) seat.connect(to);
    const cut = this.context.createBiquadFilter();
    cut.type = "highpass";
    cut.Q.value = -3;
    cut.frequency.value = floor;
    cut.connect(seat);
    return { fader: this.gain(1, this.gain(gainOf(level), cut)), ...sends };
  }

  /** Echoes that jump from ear to ear and fade away. One after the other, not in a circle: a loop must always sound the same. */
  private pingPong(out: AudioNode, room: AudioNode): { input: AudioNode; delays: DelayNode[] } {
    const { context } = this;
    const input = context.createBiquadFilter();
    input.type = "bandpass";
    input.frequency.value = 1100;
    input.Q.value = 0.4;
    let from: AudioNode = input;
    const delays = Array.from({ length: 5 }, (_, index) => {
      const delay = context.createDelay(2);
      from.connect(delay);
      const pan = context.createStereoPanner();
      pan.pan.value = index % 2 ? 0.75 : -0.75;
      delay.connect(pan);
      pan.connect(out);
      pan.connect(this.gain(0.3, room));
      from = this.gain(0.45);
      delay.connect(from);
      return delay;
    });
    return { input, delays };
  }

  /** Seats the players a piece asks for, and waits for those who have something to play. Those already there stay. */
  async prepare(piece: Piece, { sounds }: Performance, focus: Partial<Record<PartId, number>> = {}): Promise<void> {
    // An echo falls three steps later in two-beat time, four otherwise: between the notes, never on them.
    const delay = stepSeconds(piece.meter, piece.tempo) * (piece.meter === "4/4" ? 3 : 4);
    for (const echo of this.echoes) echo.delayTime.value = delay;
    for (const part of piece.parts) this.seat(part, focus[part.id] ?? 1);
    await this.ready(new Set(sounds.map(({ part }) => part)));
  }

  /** Waits for the players of some parts to be in their seats. */
  async ready(parts: Iterable<PartId>): Promise<void> {
    await Promise.all([...parts].map((id) => this.channels.get(id)!.ready));
  }

  private seat({ id, voice, volume, recipe }: Part, focus: number): void {
    const channel = this.channels.get(id)!;
    this.move(channel, channel.fader.gain, volume * focus);
    if (channel.voice === voice && channel.recipe === recipe) return;
    channel.recipe = recipe;
    channel.voice = voice;
    channel.ready = this.hire(channel, voice, recipe).catch((error) => {
      if (channel.voice === voice && channel.recipe === recipe) channel.voice = undefined; // the network may do better next time
      throw error;
    });
    channel.ready.catch(() => {}); // nobody may be waiting for a part that is silent
  }

  private async hire(channel: Channel, voice: VoiceId, recipe: Part["recipe"]): Promise<void> {
    const [trim, room, echo] = recipe ? [0, 0.15, 0] : VOICES[voice];
    const out = this.gain(gainOf(trim), channel.fader);
    const play = recipe ? workshopVoice(this.context, out, recipe) : await createInstrument(this.context, voice, out);
    // Someone may have asked for another voice in the meantime.
    if (channel.voice !== voice || channel.recipe !== recipe) return channel.ready;
    this.move(channel, channel.hall.gain, room);
    this.move(channel, channel.echo.gain, echo);
    channel.play = play;
  }

  /** Moves a fader at once while nothing plays, and slowly enough not to click afterwards. */
  private move({ play }: Channel, gain: AudioParam, value: number): void {
    if (play) gain.setTargetAtTime(value, this.context.currentTime, GLIDE);
    else gain.value = value;
  }

  /** Plays one note of a performance, `at` a moment of the context's clock. */
  play({ part, midi, velocity, length, nudge, blue, stroke }: Sound, at: number, step: number): void {
    this.channels.get(part)?.play?.({ midi, velocity, at: Math.max(this.context.currentTime, at + nudge), length: length * step, blue, stroke });
  }
}
