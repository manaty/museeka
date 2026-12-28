import { blend, css } from "../color";
import type { Easel } from "../easel";

/** Clouds with a flat foot, that drift with the wind and stay behind when the land goes by. */
export function clouds({ ctx, width, lens, light, time, unit, round }: Easel, count: number, low: number, high: number) {
  const pale = blend(light.low, [1, 1, 1], 0.45 * light.day);
  for (let index = 0; index < count; index++) {
    const chance = (salt: number) => Math.abs(Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453) % 1;
    const far = chance(1);
    const size = Math.max(unit, 1.4) * (16 + 26 * (1 - far));
    const span = width + size * 8;
    const x = ((((chance(2) * span - lens.step * lens.scale * (0.02 + 0.05 * (1 - far)) - time * (1.5 + 2.5 * (1 - far))) % span) + span) % span) - size * 4;
    const y = low + (high - low) * chance(3);
    const air = ctx.createLinearGradient(0, y - size * 0.95, 0, y);
    air.addColorStop(0, css(pale, 0.62 - far * 0.3));
    air.addColorStop(1, css(pale, 0));
    ctx.fillStyle = air;
    ctx.globalAlpha = (0.35 + 0.65 * light.day) * (1 - round * 0.4);
    ctx.beginPath();
    const puffs = 5 + Math.floor(chance(4) * 4);
    for (let puff = 0; puff < puffs; puff++) {
      const along = (puff / (puffs - 1)) * 2 - 1;
      const radius = size * (0.24 + 0.34 * (1 - along * along) + 0.16 * chance(5 + puff));
      const middle = x + along * size * 1.9;
      ctx.moveTo(middle + radius, y);
      ctx.arc(middle, y, radius, 0, Math.PI, true);
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
