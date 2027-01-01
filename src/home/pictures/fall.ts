import { mod } from "../../compose/theory";
import { mix } from "../../studio/compose/drawing";
import { css, hex, hue } from "../../studio/world/color";
import { halo } from "../../studio/world/easel";
import { onceFor, wash, type Picture } from "./sheet";

const LIGHT = hex("#c9fff6");
/** Where the blade of light cuts the pane, and the steps its height lasts. */
const [BLADE, LASTS] = [0.47, 44];
/** The lowest note of the pane and the highest. */
const [LOW, HIGH] = [33, 92];

/** A recording falls as one white wave, and leaves the blade of light as notes. */
export function fall(): Picture {
  /** How loud the piece is, twice a step. */
  const loudness = onceFor(({ performance: { sounds, length } }) => {
    const wave = new Float32Array(length * 2);
    for (const { at, velocity, length: lasts } of sounds) {
      for (let index = Math.ceil(at * 2); index < (at + lasts + 6) * 2; index++) wave[mod(index, wave.length)] += velocity * Math.exp((at - index / 2) / 2.2);
    }
    const most = Math.max(...wave);
    return wave.map((value) => value / most);
  });
  return (sheet, music, { now, clock, still }) => {
    const { ctx, tall } = sheet;
    const { performance } = music;
    wash(sheet, [0, "#0b3350"], [0.5, "#0f5a68"], [1, "#081a33"]);
    const wave = loudness(music);
    const [blade, pace] = [tall * BLADE, tall / LASTS];
    // Whoever wants less motion sees one bar after the other.
    const time = now === null ? 24 + clock * 2 : still ? Math.floor(now / 16) * 16 + 16 : now;
    for (let y = mod(time * pace, 1.7) - 1.7; y < blade; y += 1.7) {
      const at = (blade - y) / pace + time;
      // No two instants of a recording are alike.
      const grain = mod(Math.sin(Math.round(at * 40) * 12.9898) * 43758.5453, 1);
      const half = 3 + 44 * wave[mod(Math.floor(at * 2), wave.length)] * mix(0.5, 1, grain);
      ctx.fillStyle = `rgba(235,255,252,${mix(0.25, 0.95, y / blade)})`;
      ctx.fillRect(50 - half, y, half * 2, 1);
    }
    let flash = 0;
    for (const { part, at, length, midi } of performance.sounds) {
      const since = mod(time - at, performance.length);
      if (part === "drums" || part === "pad" || since > LASTS * (1 - BLADE) + length) continue;
      const fresh = Math.exp(-since / 2);
      if (now !== null) flash = Math.max(flash, fresh);
      const [head, tail] = [blade + since * pace, blade + Math.max(0, since - length) * pace];
      ctx.fillStyle = css(hue(mod(midi, 12), 0.76 + fresh * 0.18, 0.16), mix(1, 0.3, (head - blade) / (tall - blade)));
      ctx.beginPath();
      ctx.roundRect(mix(9, 91, (midi - LOW) / (HIGH - LOW)) - 2.8, tail, 5.6, Math.max(2.8, head - tail - 0.9), 2.8);
      ctx.fill();
    }
    halo({ ctx }, { x: 50, y: blade }, 62, LIGHT, 0.34 + flash * 0.3);
    const glass = ctx.createLinearGradient(0, 0, 100, 0);
    for (const [at, alpha] of [[0, 0], [0.2, 0.95], [0.8, 0.95], [1, 0]]) glass.addColorStop(at, `rgba(235,255,250,${alpha})`);
    ctx.fillStyle = glass;
    ctx.fillRect(0, blade - 0.8, 100, 1.6);
  };
}
