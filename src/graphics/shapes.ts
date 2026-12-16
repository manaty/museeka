import * as THREE from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import type { Vec3 } from "../core/types";

/** What a part is like: the same all over, or different from place to place. */
type Across<Value> = Value | ((x: number, y: number, z: number) => Value);

export type PartOptions = {
  at?: Vec3;
  scale?: Vec3;
  rotate?: Vec3;
  /** Fixed colour, or the colour the instance tint is mixed towards. */
  color?: string | ((x: number, y: number, z: number) => THREE.Color);
  /** 0 = always `color`, 1 = entirely the instance's own colour. */
  tint?: Across<number>;
  /** 0 = matte, 1 = fully lit in the instance's note colour when it sings. */
  glow?: Across<number>;
  /** How much the light differs from one facet to the next, as on cut stone. */
  grain?: number;
  /** How dark it gets at ground level. */
  footing?: number;
};

/**
 * Bakes one model part into plain vertex attributes:
 * `aBase + instanceTint * aTint` reproduces "lerp(instance colour, color)",
 * which lets every part of a model share a single material and draw call.
 */
export function part(source: THREE.BufferGeometry, options: PartOptions = {}): THREE.BufferGeometry {
  const { at = [0, 0, 0], scale = [1, 1, 1], rotate = [0, 0, 0], color = "#ffffff", tint = 0, glow = 0, grain = 0, footing = 0 } = options;
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)),
      new THREE.Vector3(...scale)
    )
  );
  geometry.deleteAttribute("uv");
  const { array, count } = geometry.attributes.position;
  const bases = new Float32Array(count * 3);
  const weights = new Float32Array(count * 2);
  const even = typeof color === "string" ? new THREE.Color(color) : null;
  const random = lots(count);
  for (let corner = 0; corner < count; corner += 3) {
    // Worked out once for the whole facet, so that edges stay crisp.
    const [a, b, c] = [corner * 3, corner * 3 + 3, corner * 3 + 6];
    const x = (array[a] + array[b] + array[c]) / 3;
    const y = (array[a + 1] + array[b + 1] + array[c + 1]) / 3;
    const z = (array[a + 2] + array[b + 2] + array[c + 2]) / 3;
    const base = even ?? (color as (x: number, y: number, z: number) => THREE.Color)(x, y, z);
    const share = typeof tint === "number" ? tint : tint(x, y, z);
    const lit = typeof glow === "number" ? glow : glow(x, y, z);
    const shade = (1 + (random() * 2 - 1) * grain) * (1 - footing * (1 - THREE.MathUtils.smoothstep(y, 0, 0.75)));
    for (let index = corner; index < corner + 3; index += 1) {
      bases[index * 3] = base.r * (1 - share) * shade;
      bases[index * 3 + 1] = base.g * (1 - share) * shade;
      bases[index * 3 + 2] = base.b * (1 - share) * shade;
      weights[index * 2] = share * shade;
      weights[index * 2 + 1] = lit;
    }
  }
  geometry.setAttribute("aBase", new THREE.BufferAttribute(bases, 3));
  geometry.setAttribute("aWeights", new THREE.BufferAttribute(weights, 2));
  return geometry;
}

/** Numbers between 0 and 1 that are the same every time. */
export function lots(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** Colours on the way from one to another. */
export function between(from: string, to: string): (share: number) => THREE.Color {
  const [start, end, mixed] = [new THREE.Color(from), new THREE.Color(to), new THREE.Color()];
  return (share) => mixed.lerpColors(start, end, share);
}

export const ball = (radius: number, detail = 1) => new THREE.IcosahedronGeometry(radius, detail);
export const gem = (radius: number) => new THREE.OctahedronGeometry(radius, 0);

/** The smallest solid around some points, like a cut stone. */
export const hull = (points: Vec3[]) => new ConvexGeometry(points.map((point) => new THREE.Vector3(...point)));

/** A block, with its edges cut off when there is an `edge`. */
export function block(width: number, height: number, depth: number, edge = 0): THREE.BufferGeometry {
  if (edge === 0) return new THREE.BoxGeometry(width, height, depth);
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  const points: Vec3[] = [];
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    points.push([i * x, j * (y - edge), k * (z - edge)], [i * (x - edge), j * y, k * (z - edge)], [i * (x - edge), j * (y - edge), k * z]);
  }
  return hull(points);
}

/** A boulder, different for each seed. */
export function boulder(seed: number, [width, height, depth]: Vec3, corners: number): THREE.BufferGeometry {
  const random = lots(seed);
  return hull(
    Array.from({ length: corners }, (_, index) => {
      // Evenly around a sphere, then pushed about.
      const up = 1 - (2 * (index + 0.5)) / corners;
      const angle = index * 2.4 + random() * 0.9;
      const across = Math.sqrt(1 - up * up);
      const size = 0.82 + random() * 0.3;
      return [Math.cos(angle) * across * size * width, up * size * height, Math.sin(angle) * across * size * depth];
    })
  );
}

/**
 * A shape turned on a wheel, from pairs of radius and height listed upwards.
 * `folds` waves go around it, as deep as `depth` says at each height.
 */
export function turned(profile: Array<[number, number]>, sides: number, folds = 0, depth: (y: number) => number = () => 0): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), sides);
  if (folds === 0) return geometry;
  const { position } = geometry.attributes;
  for (let index = 0; index < position.count; index += 1) {
    const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
    const swell = 1 + Math.cos(Math.atan2(x, z) * folds) * depth(y);
    position.setXYZ(index, x * swell, y, z * swell);
  }
  return geometry;
}

/** A limb, stem or stream along a curve through some points, as thick as `radius` says from 0 to 1 along it. */
export function limb(points: Vec3[], radius: (along: number) => number, segments: number, sides: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  const geometry = new THREE.TubeGeometry(curve, segments, 1, sides);
  const { position, normal } = geometry.attributes;
  for (let index = 0; index < position.count; index += 1) {
    const grow = radius(Math.floor(index / (sides + 1)) / segments) - 1;
    position.setXYZ(index, position.getX(index) + normal.getX(index) * grow, position.getY(index) + normal.getY(index) * grow, position.getZ(index) + normal.getZ(index) * grow);
  }
  return geometry;
}

/** A petal, leaf or feather: `at` places each point from 0 to 1 along it and from -1 to 1 across. Seen from both sides. */
export function sheet(rows: number, columns: number, at: (along: number, across: number) => Vec3): THREE.BufferGeometry {
  const points: number[] = [];
  const place = (row: number, column: number) => at(row / rows, (column / columns) * 2 - 1);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [a, b, c, d] = [place(row, column), place(row, column + 1), place(row + 1, column + 1), place(row + 1, column)];
      const halves = row === rows - 1 && distanceOf(c, d) < 1e-6 ? [[a, b, c]] : row === 0 && distanceOf(a, b) < 1e-6 ? [[a, c, d]] : [[a, b, c], [a, c, d]];
      for (const [p, q, r] of halves) points.push(...p, ...q, ...r, ...r, ...q, ...p);
    }
  }
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const distanceOf = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Copies of something, evenly around the vertical axis. */
export function around<Item>(count: number, make: (angle: number, index: number) => Item): Item[] {
  return Array.from({ length: count }, (_, index) => make((index / count) * Math.PI * 2, index));
}
