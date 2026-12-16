import { ENCOUNTER_STEP } from "../core/encounter";
import type { PathPoint, Vec3 } from "../core/types";
import { fly, type Airspace, type Course, type Drift, type Leg } from "./flight";
import { Layer, passesThrough, STONE_HEIGHT, type Box, type Island, type Stone } from "./landscape";
import { createSeededRandom, type Random } from "./random";
import type { Stop } from "./stops";

/**
 * Finds a flight that plays a piece and places the stones it needs.
 *
 * The search walks through the music keeping the few best flights so far. For
 * each next moment it tries every stone that already makes the right sound and
 * a ring of fresh spots. A leg is kept only if the real curve, at real speed,
 * stays clear of every other stone, so nothing sounds that is not written.
 *
 * When a passage comes back later in the piece, the flight is drawn back in time
 * to where it first sounded and flies over the same stones again.
 */

/** A trigger fires one look after the closest point, so pass just ahead of the beat. */
const LEAD = ENCOUNTER_STEP;
/** Shortest leg, in listening steps. */
const MIN_TICKS = 7;

// The land, in metres.
const GENTLE_SLOPE = 0.4;
const SPACING = 3.5;
const ROOMY = 6;
/** How far a song may stray into its neighbours' land for free. */
const BORDER = 12;

// The search.
const BEAM = 12;
const PER_TARGET = 3;
const MAX_RETREATS = 3;
const RETREAT = 8;
/** No retreat ever goes back further than this many moments. */
const MEMORY = (RETREAT * MAX_RETREATS * (MAX_RETREATS + 1)) / 2 + 2;
const SHARED_BONUS = 0.5;
const COMPROMISE = 20;

// Coming home for a repeated passage.
const MIN_ECHO = 4;
const RETURN_SPEED = 6;
const RETURN_NOTICE = 10;

// Turns.
const MIN_SPEED = 2.5;
/** Turns sharper than this swing out to one side. */
const HAIRPIN = (130 * Math.PI) / 180;
/** 0 crosses a stone slowly like a thrown ball, 1 at full speed like a wheel. */
const ROUNDNESS = 0.7;

/** How close a pass must be for a given sound, and how soon it can sound again. */
export type StoneShape = { across: number; up: number; cooldown: number };

export type WeaveOptions = {
  /** Changes every random choice, so each attempt is a different flight. */
  seed: number;
  /** Length of the piece, in seconds. */
  duration: number;
  shapeOf: (stop: Stop) => StoneShape;
  /** Slice of the island this song prefers, in radians. */
  sector: { bearing: number; halfWidth: number };
  onProgress?: (share: number) => void;
};

export type Weave = {
  points: PathPoint[];
  /** Stones this song had to add; the others were already there. */
  stones: Stone[];
  legs: Leg[];
  duration: number;
  /** Moments where no clean flight existed, so something may sound wrong. */
  compromises: number;
  cost: number;
};

/** How picky the search is; it only lowers its standards when nothing else fits. */
type Care = { spacing: number; topSpeed: number; headings: number[]; desperate: boolean };

const ALL_ROUND = Array.from({ length: 72 }, (_, index) => ((index % 24) * 15 + 180) % 360);
const CALM: Care = { spacing: SPACING, topSpeed: 19, headings: [0, 18, -18, 38, -38, 62, -62, 92, -92, 130, -130, 175], desperate: false };
const KEEN: Care = { spacing: 3, topSpeed: 23, headings: ALL_ROUND, desperate: false };
const DESPERATE: Care = { spacing: 1.2, topSpeed: Infinity, headings: ALL_ROUND, desperate: true };

/** One flight still in the running, as a chain of moments back to the start. */
type Branch = {
  parent: Branch | null;
  /** Last finished leg. It arrives at the stone before `stone`, whose way out was still open. */
  leg: Leg | null;
  stone: Stone;
  isNew: boolean;
  /** Ground velocity through the previous stone. */
  through: Drift;
  /** Mean ground velocity from there to `stone`. */
  toward: Drift;
  cost: number;
  /** Every stone touched, in order. */
  trail: Stone[];
  /** Stones added lately, newest last; older ones are in the weaver's `drawn` layer. */
  recent: Stone[];
};

type Option = Pick<Branch, "stone" | "isNew" | "through" | "toward" | "cost"> & { branch: Branch };

/** Weaves a song several times and settles the flight that needs the least. */
export function weaveSong(stops: Stop[], island: Island, options: WeaveOptions): Weave {
  const attempts = stops.length > 240 ? 2 : 4;
  let best: Weave | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const onProgress = (share: number) => options.onProgress?.((attempt + share) / attempts);
    const weave = new Weaver(stops, island, { ...options, seed: options.seed + attempt * 15485863, onProgress }).weave();
    if (!best || weave.cost < best.cost) best = weave;
  }
  for (const stone of best!.stones) island.songs.addStone(stone);
  for (const { samples } of best!.legs) island.songs.addAir(samples);
  return best!;
}

class Weaver {
  /** When the firefly is closest to each stone, on the grid everyone listens to. */
  private readonly times: number[] = [];
  private readonly shapes: StoneShape[];
  private readonly echoes: Array<Echo | null>;
  private readonly random: Random;
  private readonly reach: number;
  /** What every flight still in the running has in common, up to `sharedPast`. */
  private readonly drawn = new Layer();
  private sharedPast: Branch | null = null;
  private compromises = 0;

  constructor(private readonly stops: Stop[], private readonly island: Island, private readonly options: WeaveOptions) {
    let tick = -MIN_TICKS;
    for (const { time } of stops) {
      tick = Math.max(0, tick + MIN_TICKS, Math.round((time - LEAD) / ENCOUNTER_STEP));
      this.times.push(tick * ENCOUNTER_STEP);
    }
    this.shapes = stops.map(options.shapeOf);
    this.echoes = findEchoes(stops);
    this.random = createSeededRandom(options.seed);
    this.reach = Math.max(...this.shapes.map(({ across }) => across), ...island.songs.stones.map(({ across }) => across));
  }

  weave(): Weave {
    const best = this.search();
    const { stops, times } = this;
    const last = stops.length - 1;
    const stones = [...this.drawn.stones, ...best.recent];
    const legs: Leg[] = [];
    for (let branch: Branch | null = best; branch; branch = branch.parent) if (branch.leg) legs.unshift(branch.leg);
    if (last > 0) {
      const leaving = last === 1 ? best.toward : best.through;
      const closing: Course = { from: best.trail[last - 1], to: best.stone, start: times[last - 1], duration: times[last] - times[last - 1], leaving, arriving: best.toward };
      legs.push(this.flyOrForce(closing, best));
    }

    const { bearing } = this.options.sector;
    const opening: Drift = legs.length > 0 ? ground(legs[0].velocityFrom) : [Math.cos(bearing) * 6, -Math.sin(bearing) * 6];
    const ending: Drift = legs.length > 0 ? ground(legs[legs.length - 1].velocityTo) : opening;
    const duration = Math.max(this.options.duration, times[last] + 0.8);
    const first = best.trail[0];
    const runUp = times[0] > 0 && times[0] <= 0.3;
    if (times[0] > 0.3) legs.unshift(this.flyFromSky(first, opening, times[0], best));
    legs.push(this.flyToSky(best.stone, ending, times[last], duration - times[last], best));

    const points: PathPoint[] = [];
    const add = (t: number, p: Vec3, v: Vec3) => points.push({ t: rounded(t), p: p.map(rounded) as Vec3, v: v.map(rounded) as Vec3 });
    const [{ from, start, velocityFrom }] = legs;
    if (runUp) add(0, [from.x - opening[0] * start, from.y, from.z - opening[1] * start], velocityFrom);
    add(start, [from.x, from.y, from.z], velocityFrom);
    for (const leg of legs) {
      add(leg.start + leg.duration / 2, leg.middle.p, leg.middle.v);
      add(leg.start + leg.duration, [leg.to.x, leg.to.y, leg.to.z], leg.velocityTo);
    }
    return { points, stones, legs, duration, compromises: this.compromises, cost: best.cost + this.compromises * COMPROMISE };
  }

  // ─── Search ──────────────────────────────────────────────────────────────

  private search(): Branch {
    const { stops } = this;
    const beams = [this.beginnings()];
    let deadEnd = 0;
    let retreats = 0;
    for (let k = 1; k < stops.length; k += 1) {
      if (k > deadEnd) {
        retreats = 0;
        if (k % 10 === 0 && k > MEMORY) {
          this.drawShared(beams.slice(k - MEMORY, k));
          beams.fill([], 0, k - MEMORY);
        }
      }
      const width = BEAM * 2 ** retreats;
      let next = this.extend(beams[k - 1], k, width, CALM);
      if (next.length === 0) next = this.extend(beams[k - 1], k, width, KEEN);
      if (next.length === 0 && retreats < MAX_RETREATS) {
        // Dead end: go back a little and keep more flights open this time.
        deadEnd = Math.max(deadEnd, k);
        retreats += 1;
        k = Math.max(0, k - RETREAT * retreats - 1);
        continue;
      }
      if (next.length === 0) {
        next = this.extend(beams[k - 1], k, width, DESPERATE);
        this.compromises += 1;
      }
      if (next.length === 0) throw new Error(`No way to reach the notes at ${stops[k].time.toFixed(1)} s.`);
      beams[k] = next;
      this.options.onProgress?.(k / stops.length);
    }
    return beams[stops.length - 1][0];
  }

  /** Files away the part of the past that all flights share, so that looking back stays cheap and long pieces fit in memory. */
  private drawShared(beams: Branch[][]) {
    let front = new Set(beams[0]);
    while (front.size > 1) front = new Set([...front].map(({ parent }) => parent!));
    const [shared] = front;
    const fresh: Branch[] = [];
    for (let branch: Branch | null = shared; branch && branch !== this.sharedPast; branch = branch.parent) fresh.unshift(branch);
    for (const branch of fresh) {
      if (branch.isNew) this.drawn.addStone(branch.stone);
      if (branch.leg) this.drawn.addAir(branch.leg.samples);
      branch.trail = []; // later flights have their own
    }
    const filed = fresh.filter(({ isNew }) => isNew).length;
    for (const beam of beams) for (const branch of beam) branch.recent = branch.recent.slice(filed);
    this.sharedPast = shared;
  }

  private beginnings(): Branch[] {
    const { bearing, halfWidth } = this.options.sector;
    const branches: Branch[] = [];
    const begin = (stone: Stone, isNew: boolean, cost: number) =>
      branches.push({ parent: null, leg: null, stone, isNew, through: [0, 0], toward: [0, 0], cost, trail: [stone], recent: isNew ? [stone] : [] });
    for (const stone of this.island.songs.withKey(this.stops[0].sound.key)) begin(stone, false, this.placeCost(stone.x, stone.z) - SHARED_BONUS);
    for (let attempt = 0; attempt < 300 && branches.length < BEAM; attempt += 1) {
      // Look in the song's own land first, then ever further around.
      const angle = bearing + (this.random() - 0.5) * (halfWidth * 1.4 + attempt / 50);
      const radius = this.island.radius * (0.375 + this.random() * 0.27);
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      const site = this.siteCost(x, z, 0, null, CALM);
      if (site !== null) begin(this.raise(x, z, 0, angle + Math.PI / 2), true, 1 + site + this.placeCost(x, z));
    }
    if (branches.length === 0) {
      const radius = this.island.radius / 2;
      begin(this.raise(Math.sin(bearing) * radius, Math.cos(bearing) * radius, 0, bearing), true, 1);
    }
    return branches;
  }

  /** The best `width` ways to carry on to moment `k`. */
  private extend(beam: Branch[], k: number, width: number, care: Care): Branch[] {
    const { times } = this;
    const next: Branch[] = [];
    const arrivals = new Map<Stone, number>();
    const options = beam.flatMap((branch) => this.optionsFrom(branch, k, care)).sort((a, b) => a.cost - b.cost);
    for (const { branch, stone, isNew, through, toward, cost } of options) {
      if (next.length >= width && cost > next[next.length - 1].cost) break;
      const arrived = arrivals.get(stone) ?? 0;
      if (arrived >= PER_TARGET) continue;
      const airspace = this.airspace(branch, isNew ? stone : null);
      let leg: Leg | null = null;
      if (k >= 2) {
        const leaving = k === 2 ? branch.toward : branch.through;
        leg = fly({ from: branch.trail[k - 2], to: branch.stone, start: times[k - 2], duration: times[k - 1] - times[k - 2], leaving, arriving: through }, airspace, care.desperate);
        if (!leg) continue;
      }
      // Make sure the way ahead is open too, or this branch is a dead end.
      const ahead: Course = { from: branch.stone, to: stone, start: times[k - 1], duration: times[k] - times[k - 1], leaving: through, arriving: toward };
      if (!care.desperate && !fly(ahead, airspace)) continue;
      next.push({
        parent: branch,
        leg,
        stone,
        isNew,
        through,
        toward,
        cost: cost + (leg?.strain ?? 0),
        trail: [...branch.trail, stone],
        recent: isNew ? [...branch.recent, stone] : branch.recent
      });
      arrivals.set(stone, arrived + 1);
      next.sort((a, b) => a.cost - b.cost);
      if (next.length > width) next.length = width;
    }
    return next;
  }

  private optionsFrom(branch: Branch, k: number, care: Care): Option[] {
    const { times, stops, random } = this;
    const { sound } = stops[k];
    const here = branch.stone;
    const gap = times[k] - times[k - 1];
    const options: Option[] = [];

    const consider = (stone: Stone, isNew: boolean, base: number) => {
      const toward: Drift = [(stone.x - here.x) / gap, (stone.z - here.z) / gap];
      const speed = Math.hypot(...toward);
      if (speed > care.topSpeed) return;
      let through = toward;
      let cost = branch.cost + base + this.placeCost(stone.x, stone.z) * 0.5 + this.lateness(branch, stone, k) + 0.1 * Math.max(0, (speed - 11) / 4) ** 2;
      if (k >= 2) {
        through = crossing(branch, toward, times[k - 1] - times[k - 2], gap);
        const straightness = (branch.toward[0] * toward[0] + branch.toward[1] * toward[1]) / Math.max(0.01, Math.hypot(...branch.toward) * speed);
        cost += 0.22 * (1 - straightness);
      }
      options.push({ branch, stone, isNew, through, toward, cost });
    };

    const ready = (stone: Stone) => {
      if (stone === here || Math.abs(Math.log(stone.length / sound.length)) > 0.6) return false;
      for (let past = k - 2; past >= 0 && times[k] - times[past] < stone.cooldown + 0.1; past -= 1) if (branch.trail[past] === stone) return false;
      return true;
    };
    for (const stone of branch.recent) if (stone.key === sound.key && ready(stone)) consider(stone, false, 0);
    for (const stone of this.drawn.withKey(sound.key)) if (ready(stone)) consider(stone, false, 0);
    for (const stone of this.island.songs.withKey(sound.key)) if (ready(stone)) consider(stone, false, -SHARED_BONUS);

    // Fresh spots, mostly ahead.
    const course = k >= 2 ? Math.atan2(...branch.toward) : Math.atan2(here.x, here.z) + Math.PI / 2;
    const stride = Math.min(14, Math.max(SPACING + 0.2, 6.5 * gap + 1.4));
    for (const turn of care.headings) {
      const heading = course + ((turn + (random() - 0.5) * 16) * Math.PI) / 180;
      const distance = Math.max(care.spacing + 0.05, stride * (0.8 + random() * 0.5));
      const x = here.x + Math.sin(heading) * distance;
      const z = here.z + Math.cos(heading) * distance;
      const site = this.siteCost(x, z, k, branch, care);
      if (site !== null) consider(this.raise(x, z, k, heading), true, 1 + site);
    }
    return options;
  }

  /** Being too far to make it back for a repeated passage costs more the later it gets. */
  private lateness(branch: Branch, stone: Stone, k: number): number {
    const { times, echoes } = this;
    for (let r = k + 1; r < times.length && times[r] - times[k] < RETURN_NOTICE; r += 1) {
      const echo = echoes[r];
      if (!echo?.start || echo.from >= k) continue;
      const home = branch.trail[echo.from];
      return 0.06 * Math.max(0, Math.hypot(home.x - stone.x, home.z - stone.z) - 3 - RETURN_SPEED * (times[r] - times[k]));
    }
    return 0;
  }

  // ─── Places ──────────────────────────────────────────────────────────────

  /** What a spot costs whoever flies there: shore, summit and other songs' land. */
  private placeCost(x: number, z: number): number {
    const { bearing, halfWidth } = this.options.sector;
    const { shore, summit } = this.island;
    const radius = Math.hypot(x, z);
    const angle = Math.atan2(x, z) - bearing;
    const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    const abroad = Math.max(0, Math.max(0, turn - halfWidth) * radius - BORDER);
    return Math.max(0, radius - (shore - 8)) * 0.12 + Math.max(0, summit + 6 - radius) * 0.08 + Math.min(2.5, abroad * 0.05);
  }

  /** Cost of raising a stone here, or null if it would be in the way. A desperate search pays instead. */
  private siteCost(x: number, z: number, k: number, branch: Branch | null, care: Care): number | null {
    const { ground: land, landmarks, shore } = this.island;
    if (Math.hypot(x, z) > shore) return null;
    for (const landmark of landmarks) if (Math.hypot(landmark.x - x, landmark.z - z) < landmark.radius + 2) return null;
    let room = ROOMY;
    for (const stone of this.stonesWithin(branch, { x0: x - ROOMY, x1: x + ROOMY, z0: z - ROOMY, z1: z + ROOMY })) room = Math.min(room, Math.hypot(stone.x - x, stone.z - z));
    if (room < care.spacing) return null;
    const blocked = this.flownThrough(x, land.at(x, z) + STONE_HEIGHT, z, k, branch);
    if (blocked && !care.desperate) return null;
    const steepness = Math.hypot(...land.slope(x, z));
    return (blocked ? 4 : 0) + (ROOMY - room) * 0.12 + Math.max(0, steepness - GENTLE_SLOPE) * 2;
  }

  /** Would a stone here sing for a flight that is already drawn? */
  private flownThrough(x: number, y: number, z: number, k: number, branch: Branch | null): boolean {
    const { across, up } = this.shapes[k];
    if (this.island.songs.flownThrough(x, y, z, across, up) || this.drawn.flownThrough(x, y, z, across, up)) return true;
    for (let past = branch; past && past !== this.sharedPast; past = past.parent) {
      if (!past.leg) continue;
      const { box, samples } = past.leg;
      if (x < box.x0 - across || x > box.x1 + across || z < box.z0 - across || z > box.z1 + across) continue;
      if (passesThrough(samples, x, y, z, across, up)) return true;
    }
    return false;
  }

  private stonesWithin(branch: Branch | null, box: Box): Stone[] {
    const found = [...this.island.songs.stonesWithin(box), ...this.drawn.stonesWithin(box)];
    for (const stone of branch?.recent ?? []) if (stone.x > box.x0 && stone.x < box.x1 && stone.z > box.z0 && stone.z < box.z1) found.push(stone);
    return found;
  }

  private raise(x: number, z: number, k: number, heading: number): Stone {
    const stop = this.stops[k];
    return { key: stop.sound.key, x, y: this.island.ground.at(x, z) + STONE_HEIGHT, z, ...this.shapes[k], length: stop.sound.length, heading, stop };
  }

  // ─── Flying ──────────────────────────────────────────────────────────────

  private airspace(branch: Branch, planned: Stone | null = null): Airspace {
    const { ground: land, landmarks } = this.island;
    return {
      ground: land,
      landmarks,
      reach: this.reach,
      stonesWithin: (box) => (planned ? [...this.stonesWithin(branch, box), planned] : this.stonesWithin(branch, box))
    };
  }

  private flyOrForce(course: Course, branch: Branch): Leg {
    return fly(course, this.airspace(branch)) ?? fly(course, this.airspace(branch), true)!;
  }

  /** Comes down from open sky to the first stone. */
  private flyFromSky(stone: Stone, arriving: Drift, duration: number, branch: Branch): Leg {
    return this.throughSky(stone, arriving, duration, -1, branch, (sky, leaving) => ({ from: sky, to: stone, start: 0, duration, leaving, arriving }));
  }

  /** Leaves the last stone for open sky. */
  private flyToSky(stone: Stone, leaving: Drift, start: number, duration: number, branch: Branch): Leg {
    return this.throughSky(stone, leaving, duration, 1, branch, (sky, arriving) => ({ from: stone, to: sky, start, duration, leaving, arriving }));
  }

  /** Looks for a spot of sky that can be reached without touching anything. */
  private throughSky(stone: Stone, [vx, vz]: Drift, duration: number, side: 1 | -1, branch: Branch, courseTo: (sky: Stone, drift: Drift) => Course): Leg {
    const speed = Math.hypot(vx, vz);
    const courses = [0, 25, -25, 50, -50, 80, -80, 120, -120, 180].map((turn) => {
      const angle = Math.atan2(vx, vz) + (turn * Math.PI) / 180;
      const distance = side * Math.min(12, Math.max(2, speed * duration * 0.6));
      const x = stone.x + Math.sin(angle) * distance;
      const z = stone.z + Math.cos(angle) * distance;
      const y = Math.max(stone.y, this.island.ground.at(x, z) + STONE_HEIGHT) + Math.min(9, 1.5 + duration * 4);
      const drift = Math.min(3, speed * 0.4);
      return courseTo({ ...stone, x, y, z, across: 0.01, up: 0.01 }, [Math.sin(angle) * drift, Math.cos(angle) * drift]);
    });
    for (const course of courses) {
      const leg = fly(course, this.airspace(branch));
      if (leg) return leg;
    }
    return fly(courses[0], this.airspace(branch), true)!;
  }
}

const rounded = (value: number) => Math.round(value * 1000) / 1000;
const ground = ([x, , z]: Vec3): Drift => [x, z];

/**
 * How to cross a stone between two legs: along the parabola through all three,
 * at close to the speed of a circle. A sharp turn becomes a round swing, and a
 * repeated pair of stones becomes an orbit.
 */
function crossing({ toward: [ax, az], through }: Branch, [bx, bz]: Drift, before: number, after: number): Drift {
  const came = Math.hypot(ax, az);
  const angle = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
  let x = (after * ax + before * bx) / (after + before);
  let z = (after * az + before * bz) / (after + before);
  if (Math.abs(angle) > HAIRPIN) {
    // Nearly straight back: keep turning the way the last leg was already curving.
    const curving = through[0] * az - through[1] * ax;
    const side = Math.abs(curving) > 0.5 ? Math.sign(curving) : Math.sign(angle) || 1;
    const share = (Math.abs(angle) - HAIRPIN) / (Math.PI - HAIRPIN);
    const lean = (side * share * Math.max(Math.hypot(x, z), 0.5 * came)) / Math.max(0.01, came);
    x = x * (1 - share) - az * lean;
    z = z * (1 - share) + ax * lean;
  }
  const half = Math.abs(angle) / 2;
  const parabola = Math.cos(half);
  const circle = half < 0.05 ? 1 : half / Math.sin(half);
  const speed = Math.max(MIN_SPEED, Math.min(came, Math.hypot(bx, bz)) * (parabola + (circle - parabola) * ROUNDNESS));
  const length = Math.hypot(x, z) || 1;
  return [(x * speed) / length, (z * speed) / length];
}

/** An earlier moment the music is repeating. `start` marks where a repeated passage begins. */
type Echo = { from: number; start: boolean };

function findEchoes(stops: Stop[]): Array<Echo | null> {
  const count = stops.length;
  const echoes: Array<Echo | null> = new Array(count).fill(null);
  const lengths = new Int32Array(count);
  let after = new Int32Array(count + 1);
  for (let k = count - 1; k >= 0; k -= 1) {
    const here = new Int32Array(count + 1);
    for (let j = 0; j < k; j += 1) {
      if (stops[j].sound.key !== stops[k].sound.key) continue;
      here[j] = 1 + after[j + 1];
      if (here[j] >= lengths[k]) {
        lengths[k] = here[j];
        echoes[k] = { from: j, start: false };
      }
    }
    after = here;
  }
  echoes.forEach((echo, k) => {
    if (echo) echo.start = lengths[k] >= MIN_ECHO && echoes[k - 1]?.from !== echo.from - 1;
  });
  return echoes;
}
