import { layersOf } from "../../compose/piece";
import type { PartId } from "../../compose/voices";
import { mix, polar } from "../../studio/compose/drawing";
import { passageAt } from "../../studio/compose/listening";
import { rosetteOf } from "../../studio/compose/rosette";
import { halo } from "../../studio/world/easel";
import { hex } from "../../studio/world/color";
import { EMBER, onceFor, wash, type Picture } from "./sheet";

/** Hue of the glass each part shines through. */
const GLASS: Record<PartId, number> = { melody: 85, pad: 320, bass: 275, cascade: 190, drums: 30, counter: 150 };
const VIOLET = hex("#9a6be6");
/** Radius of the rose, and breadth of a pane with what parts it from the next. */
const ROSE = 45;
const [PANE, LEAD] = [10.6, 3.4];

/** The whole piece as a window: its rose turns with the music, over one tall pane for each part. */
export function rose(): Picture {
  const windows = onceFor(({ piece }) => {
    const { petals, chords, threads, notes, beats } = rosetteOf(piece);
    return {
      petals: petals.map((path) => new Path2D(path)),
      chords: chords.map(({ shape, color }) => ({ shape: new Path2D(shape), color })),
      threads: threads.map((path) => new Path2D(path)),
      notes: notes.map((note) => ({ ...note, shape: new Path2D(note.shape) })),
      beats
    };
  });
  return (sheet, music, { now, clock, glow, still }) => {
    const { ctx, tall } = sheet;
    const { piece, performance } = music;
    const { petals, chords, threads, notes, beats } = windows(music);
    wash(sheet, [0, "#35226f"], [0.5, "#42267c"], [1, "#1a1145"]);
    const center = { x: 50, y: 51 };
    halo({ ctx }, center, 66, VIOLET, 0.6);
    const turn = now === null ? null : now / performance.length;
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.scale(ROSE / 100, ROSE / 100);
    // What sounds comes to the top, unless the window must keep still.
    if (!still) ctx.rotate(-(turn ?? clock / 120) * 2 * Math.PI);
    ctx.fillStyle = "rgba(255,246,230,.09)";
    for (const petal of petals) ctx.fill(petal);
    for (const { shape, color } of chords) {
      ctx.fillStyle = color;
      ctx.fill(shape);
    }
    ctx.lineCap = "round";
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(255,246,230,.3)";
    for (const thread of threads) ctx.stroke(thread);
    for (const { shape, color, from, to } of notes) {
      const sounds = turn !== null && turn >= from && turn < to;
      ctx.lineWidth = sounds ? 9 : 5;
      ctx.strokeStyle = sounds ? "#fffaf0" : color;
      ctx.stroke(shape);
    }
    ctx.fillStyle = "rgba(255,217,138,.85)";
    for (const { x, y, size } of beats) {
      ctx.beginPath();
      ctx.arc(x, y, size * 1.4, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    if (turn !== null) halo({ ctx }, polar(ROSE * 0.95, still ? turn : 0, center), 11, EMBER, 1);

    const layers = layersOf(piece);
    const level = now === null ? layers.length : piece.tide[passageAt(piece, now)].level;
    const left = 50 - (layers.length * (PANE + LEAD) - LEAD) / 2;
    const top = center.y + ROSE + 9;
    layers.forEach(({ id }, index) => {
      const awake = index < level ? 1 : 0;
      const light = mix(0.34, 0.62, awake) + glow[id] * 0.28;
      const glass = ctx.createLinearGradient(0, top, 0, tall);
      glass.addColorStop(0, `oklch(${light + 0.1} ${mix(0.05, 0.15, awake)} ${GLASS[id]})`);
      glass.addColorStop(1, `oklch(${light - 0.2} ${mix(0.05, 0.14, awake)} ${GLASS[id]})`);
      ctx.beginPath();
      ctx.roundRect(left + index * (PANE + LEAD), top, PANE, tall, [PANE / 2, PANE / 2, 0, 0]);
      ctx.fillStyle = glass;
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = "rgba(255,246,230,.5)";
      ctx.stroke();
    });
  };
}
