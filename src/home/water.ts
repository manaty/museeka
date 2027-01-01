import { mix } from "../studio/compose/drawing";
import { css, oklch } from "../studio/world/color";
import { halo } from "../studio/world/easel";

/** A door as the evening sees it: where it stands, its hue, and how much light it gives. */
export type Lamp = { left: number; top: number; width: number; height: number; hue: number; light: number };

/** Lines of light in a reflection, and pixels between two of them. */
const [LINES, APART] = [13, 6];

/** The light of the doors, in the air around them and on the water at their feet. */
export function glimmer(ctx: CanvasRenderingContext2D, lamps: Lamp[], clock: number) {
  ctx.globalCompositeOperation = "lighter";
  for (const { left, top, width, height, hue, light } of lamps) {
    const color = oklch(0.72, 0.15, hue);
    ctx.save();
    ctx.translate(left + width / 2, top + height / 2);
    ctx.scale(1, height / width);
    halo({ ctx }, { x: 0, y: 0 }, width * mix(0.98, 1.16, light), color, mix(0.5, 1, light));
    ctx.restore();
    for (let line = 0; line < LINES; line++) {
      const far = line / LINES;
      const sway = Math.sin(clock * 1.6 + line * 1.3 + left);
      const wide = width * (0.94 - far * 0.3 + sway * 0.05 * (1 + far));
      ctx.fillStyle = css(color, mix(0.34, 0.62, light) * (1 - far) ** 1.4);
      ctx.fillRect(left + width / 2 - wide / 2 + sway * 2.5 * far, top + height + 9 + line * APART, wide, mix(2.6, 1.2, far));
    }
  }
  ctx.globalCompositeOperation = "source-over";
}
