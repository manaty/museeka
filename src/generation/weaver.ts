import { ENCOUNTER_STEP } from "../core/encounter";
import type { InstrumentId, PathPoint, Vec3 } from "../core/types";
import { fly, type Airspace, type Course, type Drift, type Leg, type Manner } from "./flight";
import { highOver, type Guide, type Mark } from "./guide";
import { BODY, Layer, passesThrough, STONE_HEIGHT, type Box, type Island, type Sector, type Spot, type Stone } from "./landscape";
import { createSeededRandom, type Random } from "./random";
import { joined, type Stop } from "./stops";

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

/** Seconds a flight goes on after its last stone. */
export const AFTERWARDS = 0.8;
/** With less time than this before the first stone, there is none to come down to it from above. */
const RUN_UP = 0.3;

// Flying with others.
/** Stones stand up to this far from the middle of the group, in metres, and as near as `COSY` for free. */
const NEARBY = 6.5;
const COSY = 4;
/** As much room as is ever kept between the stones of two instruments. */
const NEIGHBOURS = 2.6;
/** Seconds between two turns of a firefly at rest. */
const TURN = 0.9;

// The land, in metres.
const GENTLE_SLOPE = 0.4;
const SPACING = 3.5;
const ROOMY = 6;

// The search.
const BEAM = 12;
const PER_TARGET = 3;
const MAX_RETREATS = 3;
const RETREAT = 8;
/** No retreat ever goes back further than this many moments. */
const MEMORY = (RETREAT * MAX_RETREATS * (MAX_RETREATS + 1)) / 2 + 2;
/** Flights a group tries in vain before calling it a dead end. */
const PATIENCE = 500;
/** Times it goes back as far as need be, in one song. On land full of dead ends, it takes only short steps back after that. */
const WEARY = 4;
/** Where no flight goes on, one stone plays two moments in a row: the closest of this many, if it then plays for less than `TOGETHER` seconds. */
const LATEST = 5;
const TOGETHER = 3;
/** The same for a firefly alone. Every stone sings for it, so all that is left after this is a wrong note. */
const TOGETHER_ALONE = 8;
const SHARED_BONUS = 0.5;
const COMPROMISE = 20;

// Coming home for a repeated passage.
const MIN_ECHO = 4;
const RETURN_SPEED = 6;
const RETURN_NOTICE = 10;

// Turns.
const MIN_SPEED = 2.5;
/** Ways to swing from open air into the first stone, and from the last one out again, in degrees. */
const SWINGS = [0, 25, -25, 50, -50, 80, -80, 120, -120, 180];
/** Turns sharper than this swing out to one side. */
const HAIRPIN = (130 * Math.PI) / 180;
/** 0 crosses a stone slowly like a thrown ball, 1 at full speed like a wheel. */
const ROUNDNESS = 0.7;

/** How close a pass must be for a given sound, and how soon it can sound again. */
export type StoneShape = { across: number; up: number; cooldown: number };

/** The group a firefly flies with. */
export type Company = {
  guide: Guide;
  /** Where it circles while it rests, in radians. */
  seat: number;
};

export type WeaveOptions = {
  /** Changes every random choice, so each attempt is a different flight. */
  seed: number;
  /** Length of the piece, in seconds. */
  duration: number;
  shapeOf: (stop: Stop) => StoneShape;
  sector: Sector;
  /** What this firefly plays, on an island where each has its own stones and passes the others in silence. */
  instrument?: InstrumentId;
  company?: Company;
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
type Care = {
  spacing: number;
  /** Room between the stones of two instruments, which never sing for the same firefly. */
  neighbours: number;
  topSpeed: number;
  headings: number[];
  /** Fresh spots are at least this many usual strides away, and at most `FURTHEST`. */
  nearest: number;
  /** Go around the stones of other instruments too, though they stay silent. */
  polite: boolean;
  /** Times the usual speed. */
  haste: number;
  desperate: boolean;
};

const FURTHEST = 1.3;
const ALL_ROUND = Array.from({ length: 72 }, (_, index) => ((index % 24) * 15 + 180) % 360);
const CALM: Care = { spacing: SPACING, neighbours: NEIGHBOURS, topSpeed: 19, headings: [0, 18, -18, 38, -38, 62, -62, 92, -92, 130, -130, 175], nearest: 0.8, polite: true, haste: 1, desperate: false };
const KEEN: Care = { spacing: 3, neighbours: 1.6, topSpeed: 23, headings: ALL_ROUND, nearest: 0.8, polite: false, haste: 1, desperate: false };
const HASTY: Care = { spacing: 2, neighbours: 1.2, topSpeed: 40, headings: ALL_ROUND, nearest: 0.2, polite: false, haste: 2, desperate: false };
const DESPERATE: Care = { spacing: 1.2, neighbours: 1.2, topSpeed: Infinity, headings: ALL_ROUND, nearest: 0.2, polite: false, haste: 2, desperate: true };

/** A place in the air where a flight changes course, and its ground velocity there. */
type Turn = Spot & { time: number; drift: Drift };

/** A straight stretch of a way: its mean ground velocity, and how long it lasts. */
type Stretch = { drift: Drift; time: number };

/** How to get from one stone to the next: straight there, or after some time aloft with the others. */
type Way = { turns: Turn[]; first: Stretch; last: Stretch };

/** One flight still in the running, as a chain of moments back to the start. */
type Branch = {
  parent: Branch | null;
  /** Last finished way. It arrives at the stone before `stone`, whose way out was still open. The very first comes from wherever the flight begins. */
  legs: Leg[];
  stone: Stone;
  isNew: boolean;
  /** Ground velocity through the previous stone. */
  through: Drift;
  /** From there to `stone`. */
  way: Way;
  cost: number;
  /** Every stone touched, in order. */
  trail: Stone[];
  /** Stones added lately, newest last; older ones are in the weaver's `drawn` layer. */
  recent: Stone[];
};

type Option = Pick<Branch, "stone" | "isNew" | "through" | "way" | "cost"> & { branch: Branch };

const NOWHERE: Way = { turns: [], first: { drift: [0, 0], time: 1 }, last: { drift: [0, 0], time: 1 } };

/** Weaves a song several times and settles the flight that needs the least. In a group, the first that has everything will do. */
export function weaveSong(stops: Stop[], island: Island, options: WeaveOptions): Weave {
  const attempts = stops.length > 240 ? 2 : 4;
  let best: Weave | null = null;
  for (let attempt = 0; attempt < attempts && !(options.company && best?.compromises === 0); attempt += 1) {
    const onProgress = (share: number) => options.onProgress?.((attempt + share) / attempts);
    const weave = new Weaver(stops, island, { ...options, seed: options.seed + attempt * 15485863, onProgress }).weave();
    if (!best || weave.cost < best.cost) best = weave;
  }
  island.settle(best!.stones, best!.legs.map(({ samples }) => samples), options.instrument);
  return best!;
}

class Weaver {
  private readonly stops: Stop[];
  /** When the firefly is closest to each stone, on the grid everyone listens to. */
  private times: number[] = [];
  private shapes: StoneShape[] = [];
  private echoes: Array<Echo | null> = [];
  private reach = 0;
  private readonly random: Random;
  /** What every flight still in the running has in common, up to `sharedPast`. */
  private readonly drawn = new Layer();
  private sharedPast: Branch | null = null;
  private compromises = 0;
  /** Stones already there that this firefly can make sing, and the air it cannot raise more in. */
  private readonly voice: Layer;

  constructor(stops: Stop[], private readonly island: Island, private readonly options: WeaveOptions) {
    this.stops = [...stops];
    this.voice = island.voice(options.instrument);
    this.random = createSeededRandom(options.seed);
    this.study();
  }

  private study() {
    this.times = timesOf(this.stops);
    this.shapes = this.stops.map(this.options.shapeOf);
    this.echoes = findEchoes(this.stops);
    this.reach = Math.max(...this.shapes.map(({ across }) => across), ...this.voice.stones.map(({ across }) => across));
  }

  /** The flight lasts as long as the song, and goes on a little after the last stone. */
  private get end(): number {
    return Math.max(this.options.duration, this.times[this.times.length - 1] + AFTERWARDS);
  }

  /** Lets the stone before moment `k` play that moment too, which leaves more time to reach the next. */
  private join(k: number) {
    this.stops.splice(k - 1, 2, joined(this.stops[k - 1], this.stops[k]));
    this.study();
  }

  /** The best moment to `join`, up to `k` and after the first `filed`. Null when all are too far apart. */
  private closest(k: number, filed: number): number | null {
    let best: number | null = null;
    let shortest = this.options.company ? TOGETHER : TOGETHER_ALONE;
    for (let later = k; later > Math.max(0, k - LATEST) && (later === 1 || later - 2 >= filed); later -= 1) {
      const { events } = this.stops[later];
      const span = events[events.length - 1].time - this.stops[later - 1].time;
      if (span >= shortest) continue;
      best = later;
      shortest = span;
    }
    return best;
  }

  weave(): Weave {
    // Among several good flights through the stones, one may go on more easily than the rest.
    const [best] = this.search().map((flight) => ({ flight, ...this.finish(flight) })).sort((a, b) => a.forced - b.forced);
    const { legs } = best;
    for (let branch: Branch | null = best.flight; branch; branch = branch.parent) legs.unshift(...branch.legs);
    const compromises = this.compromises + best.forced;

    const points: PathPoint[] = [];
    const add = (t: number, p: Vec3, v: Vec3) => points.push({ t: rounded(t), p: p.map(rounded) as Vec3, v: v.map(rounded) as Vec3 });
    const [{ from, velocityFrom }] = legs;
    add(0, [from.x, from.y, from.z], velocityFrom);
    for (const leg of legs) {
      add(leg.start + leg.duration / 2, leg.middle.p, leg.middle.v);
      add(leg.start + leg.duration, [leg.to.x, leg.to.y, leg.to.z], leg.velocityTo);
    }
    return { points, stones: [...this.drawn.stones, ...best.flight.recent], legs, duration: this.end, compromises, cost: best.flight.cost + compromises * COMPROMISE };
  }

  /** What the search leaves open: the way to the last stone and on from there. `forced` counts what can only be flown as well as it can be. */
  private finish(flight: Branch): { legs: Leg[]; forced: number } {
    const { stone, trail, way, through } = flight;
    const { bearing } = this.options.sector;
    const across: Drift = [Math.cos(bearing) * 6, -Math.sin(bearing) * 6];
    const last = this.times.length - 1;
    const open = last === 0
      ? [this.waysIn(stone, across), this.waysOut(stone, across)]
      : [[this.course(trail[last - 1], stone, last, way, last === 1 ? way.first.drift : through, way.last.drift)], this.waysOut(stone, way.last.drift)];
    let forced = 0;
    const legs = open.flatMap((ways) => {
      for (const { polite, haste } of [CALM, KEEN, HASTY]) {
        const flown = this.flyFirst(ways, this.airspace(flight, polite), { haste });
        if (flown) return flown;
      }
      forced += 1;
      return this.fly(ways[0], this.airspace(flight, false), { force: true })!;
    });
    return { legs, forced };
  }

  // ─── Search ──────────────────────────────────────────────────────────────

  /** The best flights through all the stones, the very best first. */
  private search(): Branch[] {
    const { stops } = this;
    const beams = [this.beginnings()];
    /** Moments whose flights are filed away for good: the search never goes back there. */
    let filed = 0;
    let deadEnd = 0;
    let retreats = 0;
    let allRetreats = 0;
    let width = BEAM;
    for (let k = 1; k < stops.length; k += 1) {
      if (k > deadEnd) {
        retreats = 0;
        width = BEAM;
        if (k % 10 === 0 && k - MEMORY > filed) {
          filed = k - MEMORY;
          this.drawShared(beams.slice(filed, k));
          beams.fill([], 0, filed);
        }
      }
      let next = this.extend(beams[k - 1], k, width, CALM);
      if (next.length === 0) next = this.extend(beams[k - 1], k, width, KEEN);
      if (next.length === 0 && retreats < (allRetreats >= WEARY ? 1 : MAX_RETREATS)) {
        // Dead end: go back a little and keep more flights open this time.
        deadEnd = Math.max(deadEnd, k);
        retreats += 1;
        allRetreats += 1;
        width *= 2;
        k = Math.max(filed, k - RETREAT * retreats - 1);
        continue;
      }
      if (next.length === 0) next = this.extend(beams[k - 1], k, width, HASTY);
      const pair = next.length === 0 ? this.closest(k, filed) : null;
      if (pair !== null) {
        // Still none: one stone will play two moments, and the search takes up from the one before.
        this.join(pair);
        deadEnd = k;
        width = BEAM;
        if (pair === 1) beams[0] = this.beginnings();
        else beams[pair - 2] = beams[pair - 2].slice(0, width);
        k = Math.max(0, pair - 2);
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
    return beams[stops.length - 1];
  }

  /** Files away the past that all these flights share, so that looking back stays cheap and long pieces fit in memory. The search can still go back to the first of them. */
  private drawShared(beams: Branch[][]) {
    let front = new Set(beams[0].map(({ parent }) => parent!));
    while (front.size > 1) front = new Set([...front].map(({ parent }) => parent!));
    const [shared] = front;
    const fresh: Branch[] = [];
    for (let branch: Branch | null = shared; branch && branch !== this.sharedPast; branch = branch.parent) fresh.unshift(branch);
    for (const branch of fresh) {
      if (branch.isNew) this.drawn.addStone(branch.stone);
      for (const { samples } of branch.legs) this.drawn.addAir(samples);
      branch.trail = []; // later flights have their own
    }
    const filed = fresh.filter(({ isNew }) => isNew).length;
    for (const beam of beams) for (const branch of beam) branch.recent = branch.recent.slice(filed);
    this.sharedPast = shared;
  }

  private beginnings(): Branch[] {
    const { sector: { bearing, halfWidth }, company } = this.options;
    const branches: Branch[] = [];
    const begin = (stone: Stone, isNew: boolean, cost: number) => {
      const apart = this.apart(stone, 0);
      if (apart !== null) branches.push({ parent: null, legs: [], stone, isNew, through: [0, 0], way: NOWHERE, cost: cost + apart, trail: [stone], recent: isNew ? [stone] : [] });
    };
    for (const stone of this.voice.withKey(this.stops[0].sound.key)) begin(stone, false, this.placeCost(stone.x, stone.z) - SHARED_BONUS);
    for (let attempt = 0; attempt < 300 && branches.length < BEAM; attempt += 1) {
      // Look in the song's own land first, then ever further around.
      const angle = bearing + (this.random() - 0.5) * (halfWidth * 1.4 + attempt / 50);
      const [x, z] = company ? this.nearby(company, 0, angle) : around([0, 0], angle, this.island.radius * (0.375 + this.random() * 0.27));
      const site = this.siteCost(x, z, 0, null, company && attempt > 150 ? KEEN : CALM);
      if (site !== null) begin(this.raise(x, z, 0, angle + Math.PI / 2), true, 1 + site + this.placeCost(x, z));
    }
    if (branches.length === 0) {
      const [x, , z] = company ? company.guide.at(this.times[0]) : [Math.sin(bearing) * this.island.radius / 2, 0, Math.cos(bearing) * this.island.radius / 2];
      begin(this.raise(x, z, 0, bearing), true, 1);
    }
    return branches;
  }

  /** The best `width` ways to carry on to moment `k`. */
  private extend(beam: Branch[], k: number, width: number, care: Care): Branch[] {
    const next: Branch[] = [];
    const arrivals = new Map<Stone, number>();
    const options = beam.flatMap((branch) => this.optionsFrom(branch, k, care)).sort((a, b) => a.cost - b.cost);
    let tried = 0;
    for (const { branch, stone, isNew, through, way, cost } of options) {
      if (next.length >= width && cost > next[next.length - 1].cost) break;
      if (this.options.company && next.length === 0 && tried >= PATIENCE) break;
      tried += 1;
      const arrived = arrivals.get(stone) ?? 0;
      if (arrived >= PER_TARGET) continue;
      const airspace = this.airspace(branch, care.polite, isNew ? stone : null);
      const ways = k === 1 ? this.waysIn(branch.stone, through) : [this.course(branch.trail[k - 2], branch.stone, k - 1, branch.way, k === 2 ? branch.way.first.drift : branch.through, through)];
      const flown = this.flyFirst(ways, airspace, care);
      if (!flown && !care.desperate) continue;
      // Make sure the way ahead is open too, and the way out after the last stone, or this branch is a dead end.
      const open = this.fly(this.course(branch.stone, stone, k, way, through, way.last.drift), airspace, care) && (k < this.times.length - 1 || this.flyFirst(this.waysOut(stone, way.last.drift), airspace, care));
      if (!open && !care.desperate) continue;
      const legs = flown ?? this.fly(ways[0], airspace, { force: true })!;
      next.push({
        parent: branch,
        legs,
        stone,
        isNew,
        through,
        way,
        cost: legs.reduce((sum, { strain }) => sum + strain, cost) + (flown ? 0 : COMPROMISE) + (open ? 0 : COMPROMISE),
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
    const { company } = this.options;
    const { sound } = stops[k];
    const here = branch.stone;
    const gap = times[k] - times[k - 1];
    const options: Option[] = [];

    const consider = (stone: Stone, isNew: boolean, base: number) => {
      const apart = this.apart(stone, k);
      if (apart === null) return;
      const way = this.wayTo(here, stone, k);
      const { drift } = way.first;
      const speed = Math.hypot(...drift);
      if (speed > care.topSpeed || Math.hypot(...way.last.drift) > care.topSpeed) return;
      let through = drift;
      let cost = branch.cost + base + apart + this.placeCost(stone.x, stone.z) * 0.5 + this.lateness(branch, stone, k) + 0.1 * Math.max(0, (speed - 11) / 4) ** 2;
      if (k >= 2) {
        const { last, turns } = branch.way;
        through = crossing(last, turns.length > 0 ? turns[turns.length - 1].drift : branch.through, way.first);
        const straightness = (last.drift[0] * drift[0] + last.drift[1] * drift[1]) / Math.max(0.01, Math.hypot(...last.drift) * speed);
        cost += 0.22 * (1 - straightness);
      }
      options.push({ branch, stone, isNew, through, way, cost });
    };

    const ready = (stone: Stone) => {
      if (stone === here || Math.abs(Math.log(stone.length / sound.length)) > 0.6) return false;
      for (let past = k - 2; past >= 0 && times[k] - times[past] < stone.cooldown + 0.1; past -= 1) if (branch.trail[past] === stone) return false;
      return true;
    };
    for (const stone of branch.recent) if (stone.key === sound.key && ready(stone)) consider(stone, false, 0);
    for (const stone of this.drawn.withKey(sound.key)) if (ready(stone)) consider(stone, false, 0);
    for (const stone of this.voice.withKey(sound.key)) if (ready(stone)) consider(stone, false, -SHARED_BONUS);

    const settle = ([x, z]: Drift, heading: number) => {
      const site = this.siteCost(x, z, k, branch, care);
      if (site !== null) consider(this.raise(x, z, k, heading), true, 1 + site);
    };
    // Fresh spots, mostly ahead.
    const course = k >= 2 ? Math.atan2(...branch.way.last.drift) : Math.atan2(here.x, here.z) + Math.PI / 2;
    const stride = Math.min(14, Math.max(SPACING + 0.2, 6.5 * gap + 1.4));
    for (const turn of care.headings) {
      const heading = course + ((turn + (random() - 0.5) * 16) * Math.PI) / 180;
      const distance = Math.max(care.spacing + 0.05, stride * (care.nearest + random() * (FURTHEST - care.nearest)));
      settle(around([here.x, here.z], heading, distance), heading);
    }
    // And some around the others, wherever they are by then, or as far on the way there as one can get.
    if (company) {
      for (const turn of care.headings) {
        const [x, z] = this.nearby(company, k, course + ((turn + (random() - 0.5) * 30) * Math.PI) / 180);
        const heading = Math.atan2(x - here.x, z - here.z);
        settle(around([here.x, here.z], heading, Math.min(Math.hypot(x - here.x, z - here.z), Math.max(care.spacing + 0.05, 12 * gap * (0.8 + random() * 0.5)))), heading);
      }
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

  private placeCost(x: number, z: number): number {
    return this.island.placeCost(x, z, this.options.sector);
  }

  /** A spot within reach of the group, where it is at moment `k`. */
  private nearby({ guide }: Company, k: number, angle: number): Drift {
    const [x, , z] = guide.at(this.times[k]);
    return around([x, z], angle, NEARBY * Math.sqrt(this.random()));
  }

  /** What it costs to be this far from the others, or null if it is too far. */
  private apart({ x, z }: Stone, k: number): number | null {
    const { company } = this.options;
    if (!company) return 0;
    const [middleX, , middleZ] = company.guide.at(this.times[k]);
    const away = Math.hypot(middleX - x, middleZ - z);
    return away > NEARBY ? null : 0.04 * Math.max(0, away - COSY) ** 2;
  }

  /** Cost of raising a stone here, or null if it would be in the way. A desperate search pays instead. */
  private siteCost(x: number, z: number, k: number, branch: Branch | null, care: Care): number | null {
    const { ground: land, landmarks, shore } = this.island;
    if (Math.hypot(x, z) > shore) return null;
    for (const landmark of landmarks) if (Math.hypot(landmark.x - x, landmark.z - z) < landmark.radius + 2) return null;
    let room = ROOMY;
    for (const stone of this.stonesWithin(this.voice, branch, { x0: x - ROOMY, x1: x + ROOMY, z0: z - ROOMY, z1: z + ROOMY })) room = Math.min(room, Math.hypot(stone.x - x, stone.z - z));
    if (room < care.spacing) return null;
    const y = land.at(x, z) + STONE_HEIGHT;
    if (this.options.instrument) {
      for (const stone of this.island.songs.stonesWithin({ x0: x - NEIGHBOURS, x1: x + NEIGHBOURS, z0: z - NEIGHBOURS, z1: z + NEIGHBOURS })) if (Math.hypot(stone.x - x, stone.z - z) < care.neighbours) return null;
      if (care.polite && this.island.songs.flownThrough(x, y, z, BODY.across, BODY.up)) return null;
    }
    const blocked = this.flownThrough(x, y, z, k, branch);
    if (blocked && !care.desperate) return null;
    const steepness = Math.hypot(...land.slope(x, z));
    return (blocked ? COMPROMISE : 0) + (ROOMY - room) * 0.12 + Math.max(0, steepness - GENTLE_SLOPE) * 2;
  }

  /** Would a stone here sing for a flight that is already drawn? */
  private flownThrough(x: number, y: number, z: number, k: number, branch: Branch | null): boolean {
    const { across, up } = this.shapes[k];
    if (this.voice.flownThrough(x, y, z, across, up) || this.drawn.flownThrough(x, y, z, across, up)) return true;
    for (let past = branch; past && past !== this.sharedPast; past = past.parent) {
      for (const { box, samples } of past.legs) {
        if (x < box.x0 - across || x > box.x1 + across || z < box.z0 - across || z > box.z1 + across) continue;
        if (passesThrough(samples, x, y, z, across, up)) return true;
      }
    }
    return false;
  }

  private stonesWithin(standing: Layer, branch: Branch | null, box: Box): Stone[] {
    const found = [...standing.stonesWithin(box), ...this.drawn.stonesWithin(box)];
    for (const stone of branch?.recent ?? []) if (stone.x > box.x0 && stone.x < box.x1 && stone.z > box.z0 && stone.z < box.z1) found.push(stone);
    return found;
  }

  private raise(x: number, z: number, k: number, heading: number): Stone {
    const stop = this.stops[k];
    return { key: stop.sound.key, x, y: this.island.ground.at(x, z) + STONE_HEIGHT, z, ...this.shapes[k], length: stop.sound.length, heading, stop, singsFor: this.options.instrument };
  }

  // ─── Flying ──────────────────────────────────────────────────────────────

  /** Everything a flight has to miss. `polite` ones also go around stones that would stay silent. */
  private airspace(branch: Branch, polite: boolean, planned: Stone | null = null): Airspace {
    const { ground: land, landmarks, bodies } = this.island;
    const { instrument } = this.options;
    return {
      ground: land,
      landmarks,
      reach: this.reach,
      stonesWithin: (box) => {
        const found = this.stonesWithin(this.voice, branch, box);
        if (planned) found.push(planned);
        if (polite && instrument) for (const body of bodies.stonesWithin(box)) if (body.singsFor !== instrument) found.push(body);
        return found;
      }
    };
  }

  /** The way to a stone as a chain of courses, turning where the others are when there is time to. */
  private course(from: Stone, to: Stone, k: number, { turns }: Way, leaving: Drift, arriving: Drift): Course[] {
    return chain(from, to, this.times[k - 1], this.times[k], turns, leaving, arriving);
  }

  private wayTo(here: Stone, stone: Stone, k: number): Way {
    const [start, end] = [this.times[k - 1], this.times[k]];
    const turns = this.turnsBetween({ ...here, time: start }, { ...stone, time: end }, start, end);
    const [next, before] = [turns[0] ?? { ...stone, time: end }, turns[turns.length - 1] ?? { ...here, time: start }];
    return { turns, first: stretch(here, next, next.time - start), last: stretch(before, stone, end - before.time) };
  }

  /** Where a firefly turns with the others between two moments; nowhere when it is alone, or has no time for it. */
  private turnsBetween(before: Mark | null, after: Mark | null, start: number, end: number): Turn[] {
    if (!this.options.company) return [];
    const steps = Math.round((end - start) / ENCOUNTER_STEP);
    const parts = Math.ceil((end - start) / TURN);
    return Array.from({ length: Math.max(0, parts - 1) }, (_, index) => this.turnAt(start + Math.round(((index + 1) * steps) / parts) * ENCOUNTER_STEP, before, after));
  }

  private turnAt(time: number, before: Mark | null, after: Mark | null): Turn {
    const { guide, seat } = this.options.company!;
    const [[x, y, z], sooner, later] = [0, -ENCOUNTER_STEP, ENCOUNTER_STEP].map((delay) => guide.aloft(time + delay, before, after, seat));
    const speed = (axis: 0 | 1 | 2) => (later[axis] - sooner[axis]) / (2 * ENCOUNTER_STEP);
    // Next to a stone it is still low, and the land may rise faster than it does.
    return { x, y: Math.max(y, highOver(this.island, x, z)), z, across: 0.01, up: 0.01, climb: speed(1), time, drift: [speed(0), speed(2)] };
  }

  /** Flies a whole way, or none of it. */
  private fly(courses: Course[], airspace: Airspace, manner?: Manner): Leg[] | null {
    const { company } = this.options;
    const legs: Leg[] = [];
    for (const course of courses) {
      const leg = fly(course, airspace, manner);
      if (!leg || (!manner?.force && company?.guide.loses(leg))) return null;
      legs.push(leg);
    }
    return legs;
  }

  /** Flies the first of these ways that can be, if any. */
  private flyFirst(ways: Course[][], airspace: Airspace, manner: Manner): Leg[] | null {
    for (const way of ways) {
      const legs = this.fly(way, airspace, manner);
      if (legs) return legs;
    }
    return null;
  }

  /** Ways into the first stone, from wherever the flight begins; nothing to fly when it begins right there. */
  private waysIn(stone: Stone, arriving: Drift): Course[][] {
    const [time] = this.times;
    if (time === 0) return [[]];
    if (time <= RUN_UP) return this.runUps(stone, arriving, time);
    return this.options.company ? this.fromOthers(stone, arriving, time) : this.throughSky(stone, arriving, time, -1).map(([sky, leaving]) => [{ from: sky, to: stone, start: 0, duration: time, leaving, arriving }]);
  }

  /** Ways on after the last stone, until the flight ends. */
  private waysOut(stone: Stone, leaving: Drift): Course[][] {
    const time = this.times[this.times.length - 1];
    const duration = this.end - time;
    return this.options.company ? this.toOthers(stone, leaving, time) : this.throughSky(stone, leaving, duration, 1).map(([sky, arriving]) => [{ from: stone, to: sky, start: time, duration, leaving, arriving }]);
  }

  /** From among the others. */
  private fromOthers(stone: Stone, arriving: Drift, time: number): Course[][] {
    const mark = { ...stone, time };
    const turns = [this.turnAt(0, null, mark), ...this.turnsBetween(null, mark, 0, time)];
    const last = turns.length - 1;
    const ways = [turns, ...this.swings(turns[last], mark, arriving).map((swing) => [...turns.slice(0, last), swing])];
    return ways.map(([first, ...rest]) => chain(first, stone, 0, time, rest, first.drift, arriving));
  }

  /** When the music starts at once: a short curve from close by, at the height of the stones. */
  private runUps(stone: Stone, arriving: Drift, time: number): Course[][] {
    return [1, 0.5].flatMap((pace) =>
      SWINGS.map((degrees) => {
        const leaving = around([0, 0], Math.atan2(...arriving) + (degrees * Math.PI) / 180, Math.hypot(...arriving) * pace);
        const [x, z] = [stone.x - ((leaving[0] + arriving[0]) / 2) * time, stone.z - ((leaving[1] + arriving[1]) / 2) * time];
        return [{ from: { x, y: this.island.ground.at(x, z) + STONE_HEIGHT, z, across: 0.01, up: 0.01 }, to: stone, start: 0, duration: time, leaving, arriving }];
      })
    );
  }

  /** Back among the others. */
  private toOthers(stone: Stone, leaving: Drift, time: number): Course[][] {
    const { end } = this;
    const mark = { ...stone, time };
    const turns = [...this.turnsBetween(mark, null, time, end), this.turnAt(end, mark, null)];
    const ways = [turns, ...this.swings(turns[0], mark, leaving).map((swing) => [swing, ...turns.slice(1)])];
    return ways.map((way) => chain(stone, way[way.length - 1], time, end, way.slice(0, -1), leaving, way[way.length - 1].drift));
  }

  /** Other places for the turn next to a stone, so that the stone is flown through in one easy curve. */
  private swings(turn: Turn, { x, z, time }: Mark, [vx, vz]: Drift): Turn[] {
    const speed = Math.hypot(vx, vz);
    const away = Math.sign(turn.time - time) * Math.min(6, speed * Math.abs(turn.time - time) * 0.6);
    return SWINGS.map((degrees) => {
      const angle = Math.atan2(vx, vz) + (degrees * Math.PI) / 180;
      const spot = around([x, z], angle, away);
      return { ...turn, x: spot[0], y: Math.max(turn.y, highOver(this.island, ...spot)), z: spot[1], drift: around([0, 0], angle, speed * 0.6) };
    });
  }

  /** Spots of open sky a flight can come down from (`side` -1) or leave for (1), and its ground velocity there. */
  private throughSky(stone: Stone, [vx, vz]: Drift, duration: number, side: 1 | -1): Array<[Spot, Drift]> {
    const speed = Math.hypot(vx, vz);
    const distance = side * Math.min(12, Math.max(2, speed * duration * 0.6));
    return SWINGS.map((degrees) => {
      const angle = Math.atan2(vx, vz) + (degrees * Math.PI) / 180;
      const [x, z] = around([stone.x, stone.z], angle, distance);
      const y = Math.max(stone.y, this.island.ground.at(x, z) + STONE_HEIGHT) + Math.min(9, 1.5 + duration * 4);
      return [{ x, y, z, across: 0.01, up: 0.01 }, around([0, 0], angle, Math.min(3, speed * 0.4))];
    });
  }
}

const around = ([x, z]: Drift, angle: number, away: number): Drift => [x + Math.sin(angle) * away, z + Math.cos(angle) * away];
const stretch = (from: Spot, to: Spot, time: number): Stretch => ({ drift: [(to.x - from.x) / time, (to.z - from.z) / time], time });

function chain(from: Spot, to: Spot, start: number, end: number, turns: Turn[], leaving: Drift, arriving: Drift): Course[] {
  const spots = [from, ...turns, to];
  const times = [start, ...turns.map(({ time }) => time), end];
  const drifts = [leaving, ...turns.map(({ drift }) => drift), arriving];
  return spots.slice(1).map((spot, index) => ({ from: spots[index], to: spot, start: times[index], duration: times[index + 1] - times[index], leaving: drifts[index], arriving: drifts[index + 1] }));
}

const rounded = (value: number) => Math.round(value * 1000) / 1000;

/**
 * How to cross a stone between two legs: along the parabola through all three,
 * at close to the speed of a circle. A sharp turn becomes a round swing, and a
 * repeated pair of stones becomes an orbit. `through` is the velocity the first
 * leg began with.
 */
function crossing({ drift: [ax, az], time: before }: Stretch, through: Drift, { drift: [bx, bz], time: after }: Stretch): Drift {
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
  const lengths = new Int32Array(stops.length);
  let after = new Int32Array(stops.length + 1);
  const found: Array<number | null> = new Array(stops.length).fill(null);
  for (let k = stops.length - 1; k >= 0; k -= 1) {
    const here = new Int32Array(stops.length + 1);
    for (let j = 0; j < k; j += 1) {
      if (stops[j].sound.key !== stops[k].sound.key) continue;
      here[j] = 1 + after[j + 1];
      if (here[j] >= lengths[k]) {
        lengths[k] = here[j];
        found[k] = j;
      }
    }
    after = here;
  }
  return found.map((from, k) => (from === null ? null : { from, start: lengths[k] >= MIN_ECHO && found[k - 1] !== from - 1 }));
}

/** Puts every moment on the grid everyone listens to, no closer than the shortest leg. */
export function timesOf(stops: Array<{ time: number }>): number[] {
  let tick = -MIN_TICKS;
  return stops.map(({ time }) => {
    tick = Math.max(0, tick + MIN_TICKS, Math.round((time - LEAD) / ENCOUNTER_STEP));
    return tick * ENCOUNTER_STEP;
  });
}
