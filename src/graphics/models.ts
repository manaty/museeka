import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SoundObjectVisual } from "../core/types";

export type ModelId = SoundObjectVisual["model"];

type PartOptions = {
  at?: [number, number, number];
  scale?: [number, number, number];
  rotate?: [number, number, number];
  /** Fixed colour, or the colour the instance tint is mixed towards. */
  color?: THREE.ColorRepresentation;
  /** 0 = always `color`, 1 = entirely the instance's own colour. */
  tint?: number;
  /** 0 = matte, 1 = fully lit in the instance's note colour when it sings. */
  glow?: number;
};

/**
 * Bakes one model part into plain vertex attributes:
 * `aBase + instanceTint * aTint` reproduces "lerp(instance colour, color)",
 * which lets every part of a model share a single material and draw call.
 */
function part(source: THREE.BufferGeometry, options: PartOptions = {}): THREE.BufferGeometry {
  const { at = [0, 0, 0], scale = [1, 1, 1], rotate = [0, 0, 0], color = "#ffffff", tint = 0, glow = 0 } = options;
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate)),
      new THREE.Vector3(...scale)
    )
  );
  geometry.deleteAttribute("uv");
  const count = geometry.attributes.position.count;
  const base = new THREE.Color(color).multiplyScalar(1 - tint);
  const bases = new Float32Array(count * 3);
  const weights = new Float32Array(count * 2);
  for (let index = 0; index < count; index += 1) {
    bases.set([base.r, base.g, base.b], index * 3);
    weights.set([tint, glow], index * 2);
  }
  geometry.setAttribute("aBase", new THREE.BufferAttribute(bases, 3));
  geometry.setAttribute("aWeights", new THREE.BufferAttribute(weights, 2));
  return geometry;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylinder = (top: number, bottom: number, h: number, sides: number) => new THREE.CylinderGeometry(top, bottom, h, sides);
const ico = (radius: number, detail = 1) => new THREE.IcosahedronGeometry(radius, detail);
const octa = (radius: number) => new THREE.OctahedronGeometry(radius, 0);

const BUILDERS: Record<ModelId, () => THREE.BufferGeometry[]> = {
  flower: () => [
    part(cylinder(0.045, 0.065, 1.05, 5), { at: [0, 0.52, 0], color: "#3f8f55" }),
    part(ico(0.15, 0), { at: [0, 1.15, 0], color: "#ffd45e", glow: 0.5 }),
    ...Array.from({ length: 6 }, (_, index) => {
      const angle = (index / 6) * Math.PI * 2;
      return part(ico(0.2, 0), {
        at: [Math.cos(angle) * 0.25, 1.13, Math.sin(angle) * 0.25],
        scale: [1.25, 0.34, 0.8],
        rotate: [0, -angle, 0.25],
        tint: 0.86,
        glow: 0.35
      });
    })
  ],
  tree: () => [
    part(cylinder(0.2, 0.44, 2.35, 7), { at: [0, 1.18, 0], rotate: [0.04, 0, -0.05], color: "#6f4c38" }),
    part(cylinder(0.07, 0.11, 1, 5), { at: [-0.35, 2.05, 0], rotate: [0.15, 0, Math.PI * 0.31], color: "#6f4c38" }),
    part(ico(1), { at: [-0.5, 2.85, 0.02], scale: [1.1, 0.82, 1.05], color: "#2d6b46", tint: 0.7 }),
    part(ico(1.15), { at: [0.45, 3.1, 0.15], scale: [1.05, 0.88, 1.12], color: "#8fce62", tint: 0.8 }),
    part(ico(0.95), { at: [0.02, 3.8, -0.2], scale: [0.95, 0.74, 0.92], color: "#c4e07c", tint: 0.8 })
  ],
  rock: () => [
    part(ico(1), { at: [-0.24, 0.5, 0.05], scale: [1.25, 0.7, 0.95], rotate: [0.1, 0.4, -0.05], color: "#7b7a75" }),
    part(ico(0.76), { at: [0.56, 0.38, -0.16], scale: [1, 0.58, 0.8], rotate: [0.2, 0.1, 0.12], color: "#938f86" }),
    part(ico(0.48, 0), { at: [-0.75, 0.22, -0.36], scale: [0.9, 0.56, 0.72], rotate: [0.25, 0.5, 0.1], color: "#625f5e" })
  ],
  // A robed singer holding its note as a glowing head, with a halo behind it.
  statue: () => [
    part(cylinder(0.82, 1, 0.3, 8), { at: [0, 0.12, 0], color: "#8f8979" }),
    part(cylinder(0.64, 0.78, 0.22, 8), { at: [0, 0.37, 0], color: "#b0a892" }),
    part(cylinder(0.34, 0.6, 1.35, 8), { at: [0, 1.14, 0], color: "#cfc5a9" }),
    part(cylinder(0.2, 0.46, 0.36, 8), { at: [0, 1.97, 0], color: "#ded5ba" }),
    part(cylinder(0.09, 0.13, 1.05, 5), { at: [-0.45, 1.46, 0.12], rotate: [0.35, 0, -0.32], color: "#bfb598" }),
    part(cylinder(0.09, 0.13, 1.05, 5), { at: [0.45, 1.46, 0.12], rotate: [0.35, 0, 0.32], color: "#bfb598" }),
    part(octa(0.15), { at: [0, 1.5, 0.43], scale: [0.8, 1.3, 0.5], color: "#f3ead0", tint: 0.5, glow: 1 }),
    part(ico(0.33), { at: [0, 2.46, 0], scale: [0.92, 1.1, 0.92], color: "#f3ead0", tint: 0.3, glow: 0.9 }),
    part(new THREE.TorusGeometry(0.56, 0.035, 5, 20), { at: [0, 2.5, -0.12], color: "#e9d9a6", glow: 1 })
  ],
  // Gateway: the inner faces and keystone carry the light.
  arch: () => [
    ...[-1, 1].flatMap((side) => [
      part(box(0.78, 0.3, 0.86), { at: [side * 0.98, 0.15, 0], color: "#7d7565" }),
      part(cylinder(0.36, 0.43, 2.3, 4), { at: [side * 0.98, 1.4, 0], rotate: [0, Math.PI / 4, 0], color: side < 0 ? "#a2977c" : "#aca187" }),
      part(box(0.05, 1.75, 0.14), { at: [side * 0.69, 1.4, 0], color: "#e8dcc0", glow: 1 }),
      part(box(0.7, 0.2, 0.72), { at: [side * 0.98, 2.6, 0], color: "#8d8470" })
    ]),
    part(box(2.95, 0.42, 0.66), { at: [0, 2.9, 0], color: "#c2b797" }),
    part(box(2.5, 0.16, 0.5), { at: [0, 3.18, 0], color: "#a89d82" }),
    part(octa(0.27), { at: [0, 2.88, 0], scale: [0.85, 1.35, 1.6], color: "#f6ecd0", tint: 0.3, glow: 1 })
  ],
  crystal: () => [
    part(ico(0.62, 0), { at: [0, 0.02, 0], scale: [1.25, 0.4, 1.1], color: "#5f6468" }),
    part(octa(0.5), { at: [0, 1.12, 0], scale: [0.72, 2.2, 0.72], rotate: [0.04, 0.4, 0.05], tint: 0.82, glow: 0.8 }),
    part(octa(0.38), { at: [0.42, 0.66, 0.12], scale: [0.66, 1.8, 0.66], rotate: [0.15, 0.2, -0.42], tint: 0.74, glow: 0.62 }),
    part(octa(0.34), { at: [-0.38, 0.6, 0.18], scale: [0.66, 1.7, 0.66], rotate: [0.22, 0.9, 0.45], tint: 0.68, glow: 0.62 }),
    part(octa(0.28), { at: [-0.04, 0.48, -0.4], scale: [0.7, 1.6, 0.7], rotate: [-0.5, 0.3, 0.06], tint: 0.6, glow: 0.5 })
  ],
  bird: () => [
    part(ico(0.32), { at: [0, 0.72, 0], scale: [1.2, 0.8, 0.9], tint: 1, glow: 0.4 }),
    part(new THREE.ConeGeometry(0.26, 0.75, 3), { at: [-0.52, 0.72, 0], scale: [0.6, 0.16, 1.25], rotate: [0, 0, Math.PI * 0.5], tint: 0.88, glow: 0.3 }),
    part(new THREE.ConeGeometry(0.26, 0.75, 3), { at: [0.52, 0.72, 0], scale: [0.6, 0.16, 1.25], rotate: [0, 0, -Math.PI * 0.5], tint: 0.88, glow: 0.3 }),
    part(new THREE.ConeGeometry(0.12, 0.34, 4), { at: [0, 0.72, 0.36], scale: [0.8, 0.8, 0.8], rotate: [Math.PI * 0.5, 0, 0], color: "#f6d365" })
  ],
  crab: () => [
    part(ico(0.55), { at: [0, 0.35, 0], scale: [1.25, 0.45, 0.8], tint: 1, glow: 0.4 }),
    ...[-1, 1].flatMap((side) => [
      part(ico(0.14, 0), { at: [side * 0.55, 0.58, 0.25], color: "#fff1d7", glow: 0.6 }),
      ...[0, 1, 2].map((index) =>
        part(cylinder(0.035, 0.045, 0.8, 5), {
          at: [side * (0.45 + index * 0.16), 0.22, -0.22 + index * 0.19],
          rotate: [Math.PI * 0.5, 0, side * (0.72 + index * 0.13)],
          tint: 1
        })
      )
    ])
  ],
  temple: () => [
    part(box(4.6, 0.3, 3.8), { at: [0, 0.1, 0], color: "#8f866c" }),
    part(box(4, 0.34, 3.2), { at: [0, 0.4, 0], color: "#b3a883" }),
    part(box(3.3, 0.24, 2.6), { at: [0, 0.68, 0], color: "#d1c395" }),
    ...[-1.3, 0, 1.3].flatMap((x) =>
      [-0.95, 0.95].map((z) => part(cylinder(0.17, 0.22, 2.1, 8), { at: [x, 1.8, z], color: "#ece0b8" }))
    ),
    part(ico(0.42), { at: [0, 1.75, 0], color: "#ffe9b0", glow: 1 }),
    part(cylinder(0.3, 0.46, 0.55, 8), { at: [0, 1.05, 0], color: "#b8ab82" }),
    part(box(3.7, 0.28, 2.85), { at: [0, 2.98, 0], color: "#c3b68c" }),
    part(new THREE.ConeGeometry(2.75, 1.15, 4), { at: [0, 3.68, 0], rotate: [0, Math.PI * 0.25, 0], scale: [1, 1, 0.82], color: "#a4604a" })
  ],
  // A spring: boulders around a lit pool. Symmetric, so it sits on any slope.
  waterfall: () => [
    ...Array.from({ length: 8 }, (_, index) => {
      const angle = (index / 8) * Math.PI * 2;
      const size = 0.75 + ((index * 5) % 4) * 0.17;
      return part(ico(size), {
        at: [Math.cos(angle) * 2, 0.15, Math.sin(angle) * 2],
        scale: [1, 0.85, 1],
        rotate: [index, index * 2, 0],
        color: index % 2 ? "#6f7675" : "#858a86"
      });
    }),
    part(cylinder(1.75, 1.75, 0.5, 14), { at: [0, 0.18, 0], color: "#9fe6f2", tint: 0.3, glow: 0.3 }),
    part(cylinder(0.1, 0.3, 1.5, 6), { at: [0, 0.95, 0], color: "#dffaff", glow: 0.5 }),
    part(ico(0.34), { at: [0, 1.7, 0], scale: [1.3, 0.55, 1.3], color: "#f2feff", glow: 0.5 })
  ]
};

const cache = new Map<ModelId, THREE.BufferGeometry>();

export function modelGeometry(model: ModelId): THREE.BufferGeometry {
  let geometry = cache.get(model);
  if (!geometry) {
    geometry = mergeGeometries((BUILDERS[model] ?? BUILDERS.crystal)());
    cache.set(model, geometry);
  }
  return geometry;
}

/** Three single-triangle blades; thousands of these must stay nearly free. */
export function grassGeometry(): THREE.BufferGeometry {
  return mergeGeometries(
    [0, 1, 2].map((index) => {
      const blade = new THREE.BufferGeometry();
      blade.setAttribute("position", new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, 0.1, 0.5 + index * 0.08, 0.06], 3));
      blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      blade.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(6).fill(0), 2));
      const angle = (index / 3) * Math.PI * 2 + 0.4;
      return part(blade, { at: [Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08], rotate: [0, angle, 0], color: "#b9d46a", tint: 0.75 });
    })
  );
}
