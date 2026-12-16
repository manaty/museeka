import type { Terrain } from "./types";

/** Sculpted metres at a point, read smoothly between the cells of the relief grid. */
function reliefAt(x: number, z: number, { radius, relief }: Terrain): number {
  if (!relief) return 0;
  const { size, heights } = relief;
  const column = Math.min(size - 1, Math.max(0, ((x / radius + 1) / 2) * (size - 1)));
  const row = Math.min(size - 1, Math.max(0, ((z / radius + 1) / 2) * (size - 1)));
  const c = Math.min(size - 2, Math.floor(column));
  const r = Math.min(size - 2, Math.floor(row));
  const u = column - c;
  const v = row - r;
  const at = (dc: number, dr: number) => heights[(r + dr) * size + c + dc];
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}

/** Height of the bare land. Sculpting can dig it below zero, where the sea comes in. */
export function landHeight(x: number, z: number, terrain: Terrain): number {
  const { radius, heightScale, seed } = terrain;
  const radial = Math.sqrt(x * x + z * z) / radius;

  if (radial >= 1) {
    return 0;
  }

  const edgeFade = Math.min(1, Math.max(0, (1 - radial) / 0.24));
  const beachFade = Math.min(1, Math.max(0, (0.86 - radial) / 0.2));
  const centralDome = Math.pow(1 - radial, 1.22) * heightScale * 0.95;
  const summit = Math.exp(-((x - 4) * (x - 4) + (z + 6) * (z + 6)) / 560) * heightScale * 1.1;
  const ridge = Math.exp(-Math.pow(z * 0.72 + x * 0.28 + 8, 2) / 230) * heightScale * 0.42;
  const secondaryHill = Math.exp(-((x + 20) * (x + 20) + (z - 18) * (z - 18)) / 360) * heightScale * 0.52;
  const roughness =
    Math.sin(x * 0.22 + seed * 0.013) * 0.45 +
    Math.cos(z * 0.18 - seed * 0.017) * 0.36 +
    Math.sin((x + z) * 0.11) * 0.28;
  const inland = centralDome + summit + ridge + secondaryHill + roughness;
  const beachShelf = Math.max(0, (0.9 - radial) * heightScale * 0.18);

  return Math.max(0, (inland * beachFade + beachShelf * (1 - beachFade)) * edgeFade) + reliefAt(x, z, terrain) * edgeFade;
}

/** The highest point of the land, to the nearest few metres. */
export function summitHeight(terrain: Terrain): number {
  const { radius } = terrain;
  let highest = 0;
  for (let x = -radius; x <= radius; x += radius / 24) {
    for (let z = -radius; z <= radius; z += radius / 24) highest = Math.max(highest, landHeight(x, z, terrain));
  }
  return highest;
}

/** Height the firefly and the stones reckon with: the land, or the water over it. */
export function terrainGroundY(x: number, z: number, terrain: Terrain): number {
  return Math.max(0, landHeight(x, z, terrain));
}
