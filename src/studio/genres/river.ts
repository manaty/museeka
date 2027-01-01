import { childrenOf, GENRES, PARENTS, type GenreId } from "../../compose/genres";
import { at, mix, polar, type Point } from "../compose/drawing";

/** The colour of each water. Children mix the colours of their parents, and find their own further on. */
const HUES: Record<GenreId, number> = {
  chant: 285, ewe: 68, baroque: 272, classical: 258, waltz: 235, ragtime: 345, blues: 28, swing: 5,
  rock: 330, bossa: 145, funk: 48, reggae: 118, hiphop: 88, house: 310, chiptune: 205
};
export const waterOf = (id: GenreId, lightness = 0.74, chroma = 0.14) => `oklch(${lightness} ${chroma} ${HUES[id]})`;

/** A place on the map: down the river, then from the north bank to the south one, both from 0 to 1. */
type Place = [x: number, y: number];

const STOPS: Record<GenreId, Place> = {
  chant: [0, 0.25], ewe: [0, 0.99], baroque: [0.096, 0.2], classical: [0.192, 0.29], waltz: [0.32, 0.09],
  ragtime: [0.358, 0.5], blues: [0.4, 0.76], swing: [0.56, 0.625], rock: [0.66, 0.19], bossa: [0.73, 0.995],
  funk: [0.775, 0.58], reggae: [0.832, 0.82], hiphop: [0.942, 0.81], house: [0.97, 0.41], chiptune: [1, 0]
};
/** The tune itself waits between the two springs. */
const START: Place = [0, 0.65];

/** Stops whose name stands above, out of the way of the water. */
export const ABOVE: GenreId[] = ["baroque", "waltz", "ragtime", "swing", "funk"];

/** Where a stream turns to go around the stops it does not feed. */
const BENDS: Partial<Record<`${GenreId}-${GenreId}`, Place[]>> = {
  "classical-chiptune": [[0.52, 0.11], [0.7, 0.02]],
  "ewe-ragtime": [[0.25, 0.6]],
  "ewe-bossa": [[0.48, 1.05]],
  "ewe-reggae": [[0.4, 1.02], [0.7, 0.86]],
  "blues-rock": [[0.545, 0.32]],
  "blues-funk": [[0.565, 0.785]],
  "blues-reggae": [[0.53, 0.815]]
};

/** Water that goes from a parent to a child, comes from a spring, or runs on past the last stops. */
export type Stream = { from: GenreId | null; to: GenreId | null; path: string; ends: [Point, Point] };
export type River = { start: Point; stops: Record<GenreId, Point>; streams: Stream[]; radius: number };

/** Every stream flows east: gently at both ends, and with the way in between. */
function wind(way: Point[]): string {
  const slope = (index: number) => {
    const [before, after] = [way[index - 1], way[index + 1]];
    return before && after ? (after.y - before.y) / (after.x - before.x) : 0;
  };
  const bends = way.slice(1).map((to, index) => {
    const from = way[index];
    const reach = (to.x - from.x) / 2.4;
    return `C${at({ x: from.x + reach, y: from.y + slope(index) * reach })} ${at({ x: to.x - reach, y: to.y - slope(index + 1) * reach })} ${at(to)}`;
  });
  return `M${at(way[0])}${bends.join("")}`;
}

export function riverIn(width: number, height: number): River {
  // The names keep their size on every screen: on a low map, the stops make room for them.
  const radius = Math.max(30, Math.min(58, Math.max(40, width * 0.031), height / 7.5 - 30));
  const breadth = radius * 0.29;
  const place = ([x, y]: Place): Point => ({ x: mix(radius + 50, width - radius - 50, x), y: mix(radius + 33, height - radius - 52, y) });
  const routes = GENRES.flatMap((to) => PARENTS[to].map((from) => ({ from, to, way: [STOPS[from], ...(BENDS[`${from}-${to}`] ?? []), STOPS[to]].map(place) })));
  type Route = (typeof routes)[number];

  /** Streams leave a stop, and reach it, side by side and without crossing each other. */
  const berth = (route: Route, end: "from" | "to") => {
    const next = ({ way }: Route) => (end === "from" ? way[1] : way[way.length - 2]).y;
    const side = routes.filter((each) => each[end] === route[end]).sort((a, b) => next(a) - next(b));
    return (side.indexOf(route) - (side.length - 1) / 2) * breadth;
  };
  const moor = ({ x, y }: Point, by: number): Point => ({ x, y: y + by });
  const stream = (from: GenreId | null, to: GenreId | null, way: Point[]): Stream => ({ from, to, path: wind(way), ends: [way[0], way[way.length - 1]] });

  return {
    radius,
    start: place(START),
    stops: Object.fromEntries(GENRES.map((id) => [id, place(STOPS[id])])) as Record<GenreId, Point>,
    streams: [
      ...GENRES.filter((id) => PARENTS[id].length === 0).flatMap((id) =>
        [-1, 0, 1].map((brook) => stream(null, id, [{ x: -radius, y: place(STOPS[id]).y + brook * breadth * 3 }, moor(place(STOPS[id]), brook * breadth)]))
      ),
      ...routes.map((route) => stream(route.from, route.to, [moor(route.way[0], berth(route, "from")), ...route.way.slice(1, -1), moor(route.way[route.way.length - 1], berth(route, "to"))])),
      ...GENRES.filter((id) => childrenOf(id).length === 0).map((id) => {
        const from = place(STOPS[id]);
        return stream(id, null, [from, { x: Math.min(width, from.x + radius * 2.1), y: from.y }]);
      })
    ]
  };
}

/** A canal between two rows of the mixing table: level at both ends, with a round bend at each turn. */
export function canal(from: Point, to: Point): string {
  const down = Math.sign(to.y - from.y);
  const bend = Math.min(to.x - from.x, Math.abs(to.y - from.y)) / 2;
  const corner = (turn: number) => `a${bend} ${bend} 0 0 ${turn > 0 ? 1 : 0} ${bend} ${bend * down}`;
  return `M${at(from)}H${(from.x + to.x) / 2 - bend}${corner(down)}V${to.y - bend * down}${corner(-down)}H${to.x}`;
}

/** The share of a stop after which the firefly leaves for the next one. */
const LEAVE = 0.93;

/** The firefly goes once around a stop with the music, then flies to the top of the next one. */
export function firefly(from: Point, to: Point | null, radius: number, turn: number): Point {
  if (!to || turn < LEAVE) return polar(radius, turn, from);
  const share = (turn - LEAVE) / (1 - LEAVE);
  const ease = share * share * (3 - 2 * share);
  const [leave, land] = [polar(radius, LEAVE, from), polar(radius, 0, to)];
  const over = { x: (leave.x + land.x) / 2, y: Math.min(leave.y, land.y) - radius };
  const along = (axis: "x" | "y") => mix(mix(leave[axis], over[axis], ease), mix(over[axis], land[axis], ease), ease);
  return { x: along("x"), y: along("y") };
}
