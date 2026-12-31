import { createSeededRandom } from "../../generation/random";
import { currentTo, homeAmong, islandsOf, type Island } from "../../compose/journeys";
import type { Chord, Mode } from "../../compose/theory";
import { between, mix, polar, smooth, type Point } from "./drawing";

export const nameOf = ({ degree, borrowed }: Chord) => (borrowed ? `${degree}-${borrowed.root}-${borrowed.major}` : `${degree}`);

export type Spot = Island & Point & { id: string; home: boolean };

/**
 * Lays the islands of a mode on the sea: the brighter to the right, the tenser to the top. Those that
 * would touch drift apart, except home, which stays where it is.
 */
export function spotsIn(mode: Mode, size: number, { left, right, top, bottom }: { left: number; right: number; top: number; bottom: number }, visited: Chord[] = []): Spot[] {
  const islands = islandsOf(mode, visited);
  const home = nameOf(homeAmong(mode, visited));
  const lights = islands.map(({ light }) => light);
  const [dark, bright] = [Math.min(...lights), Math.max(...lights)];
  const highest = Math.max(...islands.map(({ tension }) => tension));
  const spots = islands.map((island) => ({
    ...island,
    id: nameOf(island.chord),
    home: nameOf(island.chord) === home,
    x: mix(left + size, right - size, (island.light - dark) / (bright - dark)),
    y: mix(bottom - size, top + size, island.tension / highest)
  }));
  const gap = { x: size * 2.9, y: size * 2.5 };
  for (let round = 0; round < 240; round++) {
    for (const [index, a] of spots.entries()) {
      for (const b of spots.slice(index + 1)) {
        const [dx, dy] = [(b.x - a.x) / gap.x || 0.01, (b.y - a.y) / gap.y || 0.01];
        const distance = Math.hypot(dx, dy);
        if (distance >= 1) continue;
        const push = (1 - distance) / distance / 2;
        const share = a.home ? 0 : b.home ? 2 : 1;
        a.x -= dx * push * gap.x * share;
        a.y -= dy * push * gap.y * share;
        b.x += dx * push * gap.x * (2 - share);
        b.y += dy * push * gap.y * (2 - share);
      }
    }
    for (const spot of spots) {
      spot.x = between(spot.x, left + size, right - size);
      spot.y = between(spot.y, top + size, bottom - size);
    }
  }
  return spots;
}

/** The coast of an island, always the same for the same chord. */
export function coastOf(id: string, size: number): string {
  const random = createSeededRandom([...id].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7));
  return smooth(Array.from({ length: 9 }, (_, index) => polar(size * (0.88 + random() * 0.26), (index + random() * 0.4) / 9)), true);
}

/** A way between two islands that bows to its right, so that going and coming back are two ways. */
export function wayBetween(from: Point, to: Point, shore: number): { path: string; along: (share: number) => Point } {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const distance = Math.hypot(dx, dy) || 1;
  const bow = Math.min(distance * 0.2, 46);
  const bend = { x: (from.x + to.x) / 2 - (dy / distance) * bow * 2, y: (from.y + to.y) / 2 + (dx / distance) * bow * 2 };
  const along = (share: number) => {
    const [a, b, c] = [(1 - share) ** 2, 2 * share * (1 - share), share ** 2];
    return { x: a * from.x + b * bend.x + c * to.x, y: a * from.y + b * bend.y + c * to.y };
  };
  const edge = Math.min(0.45, shore / distance);
  return { path: smooth(Array.from({ length: 9 }, (_, index) => along(mix(edge, 1 - edge, index / 8)))), along };
}

/** The islands a chord is drawn to, strongest first. */
export const currentsFrom = (mode: Mode, chord: Chord, spots: Spot[]) =>
  spots
    .map((spot) => ({ spot, pull: currentTo(mode, chord, spot.chord) }))
    .filter(({ pull }) => pull >= 0.6)
    .sort((a, b) => b.pull - a.pull)
    .slice(0, 3);
