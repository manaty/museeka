import { landHeight } from "../core/terrain";
import type { InstrumentId, IslandScene, Terrain } from "../core/types";
import type { Stop } from "./stops";

/** Centre of every stone's field: the height of the opening in an arch. */
export const STONE_HEIGHT = 1.6;

export type Spot = {
  x: number;
  y: number;
  z: number;
  /** A firefly inside these radii makes the stone sing; a safety margin is included. */
  across: number;
  up: number;
  /** Only a place in the air, where a firefly passes while it rests: how fast it goes up there, in m/s. */
  climb?: number;
};

export type Stone = Spot & {
  key: string;
  length: number;
  cooldown: number;
  /** Direction of the first flight through it, in radians. */
  heading: number;
  stop: Stop;
  /** The one firefly that makes it sing, where several fly together. */
  singsFor?: InstrumentId;
};

export type Box = { x0: number; x1: number; z0: number; z1: number };

/** Upright cylinders nothing may fly through or stand on. */
export type Landmark = { x: number; z: number; radius: number; height: number };

const BUILDINGS: Record<string, Pick<Landmark, "radius" | "height">> = {
  temple: { radius: 4.4, height: 7.5 },
  waterfall: { radius: 3.8, height: 3.4 }
};

export function landmarksOf(buildings: Array<Pick<IslandScene["visualObjects"][number], "kind" | "transform">>): Landmark[] {
  return buildings.flatMap(({ kind, transform }) => (BUILDINGS[kind] ? { x: transform.position[0], z: transform.position[2], ...BUILDINGS[kind] } : []));
}

/** Terrain height, baked on a grid of a metre or less: the search asks for it constantly. */
export class Ground {
  private readonly step: number;
  private readonly size: number;
  private readonly half: number;
  private readonly heights: Float32Array;

  constructor(terrain: Terrain) {
    const { radius, relief } = terrain;
    // Every point someone sculpted is on the grid too: a peak in between would be missed.
    const cell = relief ? (2 * radius) / (relief.size - 1) : 1;
    this.step = cell / Math.ceil(cell);
    this.half = radius + Math.ceil(8 / this.step) * this.step;
    this.size = Math.round((2 * this.half) / this.step) + 1;
    this.heights = new Float32Array(this.size * this.size);
    for (let row = 0; row < this.size; row += 1) {
      for (let column = 0; column < this.size; column += 1) {
        this.heights[row * this.size + column] = landHeight(column * this.step - this.half, row * this.step - this.half, terrain);
      }
    }
  }

  at(x: number, z: number): number {
    const column = Math.min(this.size - 1.001, Math.max(0, (x + this.half) / this.step));
    const row = Math.min(this.size - 1.001, Math.max(0, (z + this.half) / this.step));
    const c = Math.floor(column);
    const r = Math.floor(row);
    const u = column - c;
    const v = row - r;
    const i = r * this.size + c;
    const h = this.heights;
    // Where the land goes under, the water is what one flies over.
    return Math.max(0, (h[i] * (1 - u) + h[i + 1] * u) * (1 - v) + (h[i + this.size] * (1 - u) + h[i + this.size + 1] * u) * v);
  }

  slope(x: number, z: number): [number, number] {
    return [(this.at(x + 0.75, z) - this.at(x - 0.75, z)) / 1.5, (this.at(x, z + 0.75) - this.at(x, z - 0.75)) / 1.5];
  }
}

const CELL = 4;
const cellAt = (column: number, row: number) => (column + 512) * 1024 + row + 512;
const cellOf = (x: number, z: number) => cellAt(Math.floor(x / CELL), Math.floor(z / CELL));

/** Stones and the air already flown through, filed by place so looking around is cheap. */
export class Layer {
  readonly stones: Stone[] = [];
  private readonly stonesByCell = new Map<number, Stone[]>();
  private readonly stonesByKey = new Map<string, Stone[]>();
  private readonly airByCell = new Map<number, number[]>();

  addStone(stone: Stone) {
    this.stones.push(stone);
    file(this.stonesByCell, cellOf(stone.x, stone.z), stone);
    file(this.stonesByKey, stone.key, stone);
  }

  /** `samples` holds x, y, z in a row for every moment of a flight. */
  addAir(samples: Float32Array) {
    for (let i = 0; i < samples.length; i += 3) file(this.airByCell, cellOf(samples[i], samples[i + 2]), samples[i], samples[i + 1], samples[i + 2]);
  }

  withKey(key: string): Stone[] {
    return this.stonesByKey.get(key) ?? [];
  }

  stonesWithin({ x0, x1, z0, z1 }: Box): Stone[] {
    const found: Stone[] = [];
    for (let column = Math.floor(x0 / CELL); column <= Math.floor(x1 / CELL); column += 1) {
      for (let row = Math.floor(z0 / CELL); row <= Math.floor(z1 / CELL); row += 1) {
        const stones = this.stonesByCell.get(cellAt(column, row));
        if (stones) found.push(...stones);
      }
    }
    return found;
  }

  /** Has any flight passed within these radii of a point? */
  flownThrough(x: number, y: number, z: number, across: number, up: number): boolean {
    for (let column = Math.floor((x - across) / CELL); column <= Math.floor((x + across) / CELL); column += 1) {
      for (let row = Math.floor((z - across) / CELL); row <= Math.floor((z + across) / CELL); row += 1) {
        const air = this.airByCell.get(cellAt(column, row));
        if (air && passesThrough(air, x, y, z, across, up)) return true;
      }
    }
    return false;
  }
}

function file<Key, Item>(drawers: Map<Key, Item[]>, key: Key, ...items: Item[]) {
  const drawer = drawers.get(key);
  if (drawer) drawer.push(...items);
  else drawers.set(key, items);
}

export function passesThrough(air: ArrayLike<number>, x: number, y: number, z: number, across: number, up: number): boolean {
  for (let i = 0; i < air.length; i += 3) {
    const dx = (air[i] - x) / across;
    const dy = (air[i + 1] - y) / up;
    const dz = (air[i + 2] - z) / across;
    if (dx * dx + dy * dy + dz * dz < 1) return true;
  }
  return false;
}

/** Where stones stand, as shares of the island's radius: off the summit and clear of the waves. */
const SUMMIT = 20 / 96;
const SHORE = 76 / 96;
/** How far a song may stray into its neighbours' land for free. */
const BORDER = 12;

/** Slice of the island a song prefers, in radians. */
export type Sector = { bearing: number; halfWidth: number };

/** The bulk of a stone, which fireflies of other instruments fly around without making it sing. */
export const BODY = { across: 1.2, up: 1.4 };

/** The land, its buildings and every song already woven on it. */
export class Island {
  readonly ground: Ground;
  /** Every stone and all the air flown through. */
  readonly songs = new Layer();
  /** The stones again, only as large as they look. */
  readonly bodies = new Layer();
  readonly radius: number;
  readonly summit: number;
  readonly shore: number;
  private readonly voices = new Map<InstrumentId, Layer>();

  constructor(terrain: Terrain, readonly landmarks: Landmark[]) {
    this.ground = new Ground(terrain);
    this.radius = terrain.radius;
    this.summit = terrain.radius * SUMMIT;
    this.shore = terrain.radius * SHORE;
  }

  /** What matters to one firefly's music: the stones of its instrument, or all of them when it plays alone. */
  voice(instrument?: InstrumentId): Layer {
    if (!instrument) return this.songs;
    let layer = this.voices.get(instrument);
    if (!layer) this.voices.set(instrument, (layer = new Layer()));
    return layer;
  }

  /** What a spot costs whoever flies there: shore, summit and other songs' land. `margin` keeps that much further from the first two. */
  placeCost(x: number, z: number, { bearing, halfWidth }: Sector, margin = 0): number {
    const radius = Math.hypot(x, z);
    const angle = Math.atan2(x, z) - bearing;
    const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    const abroad = Math.max(0, Math.max(0, turn - halfWidth) * radius - BORDER);
    return Math.max(0, radius - (this.shore - 8 - margin)) * 0.12 + Math.max(0, this.summit + 6 + margin - radius) * 0.08 + Math.min(2.5, abroad * 0.05);
  }

  /** Raises the stones of a finished flight. */
  settle(stones: Stone[], air: Float32Array[], instrument?: InstrumentId) {
    for (const layer of new Set([this.songs, this.voice(instrument)])) {
      for (const stone of stones) layer.addStone(stone);
      for (const samples of air) layer.addAir(samples);
    }
    if (instrument) for (const stone of stones) this.bodies.addStone({ ...stone, ...BODY });
  }
}
