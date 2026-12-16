import * as THREE from "three";
import { InstancedField } from "./InstancedField";
import { modelGeometry, type ModelId } from "./models";

const SIZE = 288;

/** Draws models on their own, lit like the island at sunset, for pages that show them as pictures. */
export function createPortraits() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight("#ffd9a8", 3.4);
  sun.position.set(-3, 4, 5);
  const sky = new THREE.DirectionalLight("#8f9dff", 1.6);
  sky.position.set(4, 3, -4);
  scene.add(new THREE.HemisphereLight("#ffe7d2", "#3d4680", 1.5), sun, sky);
  const camera = new THREE.PerspectiveCamera(10, 1, 1, 100); // a long lens: up close, models dissolve
  const uniforms = { uTime: { value: 0 }, uGlowGain: { value: 0.7 }, uRise: { value: Infinity } };

  return {
    /** A picture as a data URL, with nothing behind the model. */
    draw(model: ModelId, color: string): string {
      const geometry = modelGeometry(model, true);
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      const middle = (min.y + max.y) / 2;
      const extent = Math.max(max.y - min.y, Math.hypot(max.x - min.x, max.z - min.z) * 0.86);
      const distance = (extent * 0.6) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.position.set(0, middle + distance * 0.2, distance);
      camera.lookAt(0, middle, 0);

      const field = new InstancedField(geometry, [{ transform: { position: [0, 0, 0], rotation: [0, 28, 0], scale: [1, 1, 1] }, tint: new THREE.Color(color) }], uniforms);
      field.setState(0, 0, 1);
      scene.add(field.mesh);
      renderer.render(scene, camera);
      const picture = renderer.domElement.toDataURL();
      scene.remove(field.mesh);
      field.dispose();
      return picture;
    },
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
