import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { SoundObjectVisual } from "../core/types";
import { SCULPTURES } from "./sculptures";
import { part } from "./shapes";

export type ModelId = SoundObjectVisual["model"];

const carved = { fine: new Map<ModelId, THREE.BufferGeometry>(), light: new Map<ModelId, THREE.BufferGeometry>() };

/** A whole model in one piece: light, or `fine` to be seen from close by. */
export function modelGeometry(model: ModelId, fine = false): THREE.BufferGeometry {
  const models = fine ? carved.fine : carved.light;
  let geometry = models.get(model);
  if (!geometry) {
    geometry = mergeGeometries((SCULPTURES[model] ?? SCULPTURES.crystal)(fine));
    geometry.computeBoundingSphere();
    models.set(model, geometry);
  }
  return geometry;
}

/** Fine models take a while to make the first time. */
export const hasFineModel = (model: ModelId) => carved.fine.has(model);

/** Three single-triangle blades; thousands of these must stay nearly free. */
export function grassGeometry(): THREE.BufferGeometry {
  return mergeGeometries(
    [0, 1, 2].map((index) => {
      const blade = new THREE.BufferGeometry();
      blade.setAttribute("position", new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, 0.1, 0.5 + index * 0.08, 0.06], 3));
      blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      const angle = (index / 3) * Math.PI * 2 + 0.4;
      return part(blade, { at: [Math.cos(angle) * 0.08, 0, Math.sin(angle) * 0.08], rotate: [0, angle, 0], color: "#b9d46a", tint: 0.75 });
    })
  );
}
