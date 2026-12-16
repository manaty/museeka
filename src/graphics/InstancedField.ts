import * as THREE from "three";
import type { Transform } from "../core/types";

export type InstanceSpec = {
  transform: Transform;
  tint: THREE.Color;
  glow?: THREE.Color;
  /** Seconds it waits before coming out of the ground. */
  delay?: number;
};

export type FieldOptions = { sway?: number; castShadow?: boolean; doubleSided?: boolean };

export type FieldUniforms = {
  uTime: { value: number };
  uGlowGain: { value: number };
  /** Seconds since the stones started coming out of the ground. */
  uRise: { value: number };
};

/** One stone takes this long to come up, and the last one waits this long to start. */
export const RISE_ONE = 1.1;
export const RISE_SPREAD = 2.6;

/** Copies nearer than this many times their own radius are drawn from the fine model. */
const CLOSE = 18;
/** Seconds a copy takes to change from one model to the other. */
const HAND_OVER = 0.25;

const RISE_GLSL = /* glsl */ `
  attribute float iDelay;
  uniform float uRise;
  float buriedBy() {
    float left = 1.0 - clamp((uRise - iDelay) / ${RISE_ONE.toFixed(2)}, 0.0, 1.0);
    return left * left * left * 4.6;
  }
`;

const BAYER_GLSL = /* glsl */ `
  float bayer4(vec2 p) {
    ivec2 i = ivec2(mod(p, 4.0));
    int index = i.x + i.y * 4;
    int table[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(table[index]) + 0.5) / 16.0;
  }
`;

/** What each copy has of its own, and how many numbers that takes. */
const PER_COPY = { iTint: 3, iGlow: 3, iState: 3, iDelay: 1 };

/** Passes a value of the copies on to those drawn from the fine model. */
type Relay = { from: THREE.BufferAttribute; to: THREE.BufferAttribute; seen: number };

/**
 * One draw call for every copy of a model, and a second one for the few near
 * the camera once there is a finer model for them. Each copy carries its own
 * tint, note colour and live state: x = flash (the note ringing right now),
 * y = awake (it has sung during this piece and stays softly lit), z = how far
 * the fine model has taken over from the light one.
 */
export class InstancedField {
  readonly mesh: THREE.InstancedMesh;
  private readonly state: THREE.BufferAttribute;
  private readonly uniforms: FieldUniforms & { uSway: { value: number } };
  private readonly options: FieldOptions;
  private closeUp: THREE.InstancedMesh | null = null;
  private readonly body = new THREE.Sphere();
  private relays: Relay[] = [];
  /** The copies drawn from the fine model, once there has been a first look. */
  private near: number[] | null = null;

  constructor(source: THREE.BufferGeometry, instances: InstanceSpec[], uniforms: FieldUniforms, options: FieldOptions = {}) {
    this.options = options;
    this.uniforms = { ...uniforms, uSway: { value: options.sway ?? 0 } };
    this.mesh = this.createMesh(source, instances.length, false);
    this.mesh.castShadow = options.castShadow ?? true;
    this.mesh.customDepthMaterial = createDepthMaterial(uniforms);
    const { iTint, iGlow, iDelay, iState } = this.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>;
    this.state = iState;
    this.state.setUsage(THREE.DynamicDrawUsage);
    instances.forEach(({ transform, tint, glow = tint, delay = 0 }, index) => {
      iTint.setXYZ(index, tint.r, tint.g, tint.b);
      iGlow.setXYZ(index, glow.r, glow.g, glow.b);
      iDelay.setX(index, delay);
      this.place(index, transform);
    });
  }

  private createMesh(source: THREE.BufferGeometry, count: number, fine: boolean): THREE.InstancedMesh {
    const geometry = new THREE.BufferGeometry();
    const shared = Object.entries(source.attributes);
    for (const [name, attribute] of shared) geometry.setAttribute(name, attribute);
    for (const [name, size] of Object.entries(PER_COPY)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * size), size));
    // The model itself stays on the graphics card for the next field that draws it.
    geometry.addEventListener("dispose", () => shared.forEach(([name]) => geometry.deleteAttribute(name)));
    const mesh = new THREE.InstancedMesh(geometry, createMaterial(this.uniforms, fine, this.options.doubleSided ?? false), count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  place(index: number, { position, rotation, scale }: Transform) {
    const [rx, ry, rz] = rotation.map((degrees) => THREE.MathUtils.degToRad(degrees));
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    this.mesh.setMatrixAt(index, new THREE.Matrix4().compose(new THREE.Vector3(...position), turn, new THREE.Vector3(...scale)));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setState(index: number, flash: number, awake: number) {
    this.state.setXY(index, flash, awake);
  }

  commitState() {
    this.state.needsUpdate = true;
  }

  get refined(): boolean {
    return this.closeUp !== null;
  }

  /** Has the copies near the camera drawn from a finer model from now on. Shadows keep the light one. */
  refine(source: THREE.BufferGeometry) {
    const { mesh } = this;
    const closeUp = this.createMesh(source, mesh.count, true);
    closeUp.count = 0;
    mesh.add(closeUp);
    const relay = (from: THREE.BufferAttribute, to: THREE.BufferAttribute): Relay => ({ from, to: to.setUsage(THREE.DynamicDrawUsage), seen: -1 });
    this.relays = [
      relay(mesh.instanceMatrix, closeUp.instanceMatrix),
      ...Object.keys(PER_COPY).map((name) => relay(mesh.geometry.getAttribute(name) as THREE.BufferAttribute, closeUp.geometry.getAttribute(name) as THREE.BufferAttribute))
    ];
    if (source.boundingSphere) this.body.copy(source.boundingSphere);
    this.closeUp = closeUp;
  }

  /**
   * Hands the copies near the camera over to the fine model, and takes back those
   * left behind. `detail` is how far it goes: 1 = all the way, 0 = not at all.
   */
  lookFrom(eye: THREE.Vector3, view: THREE.Frustum, detail: number, dt: number) {
    const { closeUp, body, state } = this;
    if (!closeUp) return;
    const { array } = this.mesh.instanceMatrix;
    const around = new THREE.Sphere();
    const near: number[] = [];
    for (let index = 0; index < this.mesh.count; index += 1) {
      const at = index * 16;
      const scale = Math.hypot(array[at + 4], array[at + 5], array[at + 6]);
      const before = state.getZ(index);
      around.center.set(array[at + 12], array[at + 13], array[at + 14]);
      // A little further on the way out, so that none hesitates at the limit.
      const close = around.center.distanceTo(eye) < body.radius * scale * CLOSE * detail * (before > 0 ? 1.04 : 1);
      if (!close && before === 0) continue;
      around.center.y += body.center.y * scale;
      around.radius = body.radius * scale * 1.2; // stones swell a little as they sing
      const seen = view.intersectsSphere(around);
      // It changes at once at first sight, and out of sight.
      const share = seen && this.near ? THREE.MathUtils.clamp(before + (close ? dt : -dt) / HAND_OVER, 0, 1) : Number(close);
      if (share !== before) {
        state.setZ(index, share);
        state.needsUpdate = true;
      }
      if (seen && share > 0) near.push(index);
    }
    const same = near.length === this.near?.length && near.every((index, slot) => index === this.near?.[slot]);
    for (const relay of this.relays) {
      if (same && relay.seen === relay.from.version) continue;
      near.forEach((index, slot) => relay.to.copyAt(slot, relay.from, index));
      relay.to.needsUpdate = true;
      relay.seen = relay.from.version;
    }
    closeUp.count = near.length;
    this.near = near;
  }

  dispose() {
    for (const mesh of [this.mesh, this.closeUp]) {
      mesh?.geometry.dispose();
      (mesh?.material as THREE.Material | undefined)?.dispose();
      mesh?.customDepthMaterial?.dispose();
      mesh?.dispose();
    }
  }
}

/** Shadows come up with the stones that cast them. */
function createDepthMaterial({ uRise }: FieldUniforms): THREE.Material {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRise = uRise;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${RISE_GLSL}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y -= buriedBy();");
  };
  return material;
}

function createMaterial(uniforms: Record<string, { value: number }>, fine: boolean, doubleSided: boolean): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ flatShading: true, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
  if (fine) material.defines = { FINE: "" };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec3 aBase;
        attribute vec2 aWeights;
        attribute vec3 iTint;
        attribute vec3 iGlow;
        attribute vec3 iState;
        uniform float uTime;
        uniform float uSway;
        varying vec3 vBase;
        varying vec3 vEmit;
        varying float vClose;
        ${RISE_GLSL}`
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        transformed *= 1.0 + iState.x * 0.14;
        transformed.y -= buriedBy();
        vec2 swayAt = instanceMatrix[3].xz;
        float swayPhase = uTime * 1.3 + swayAt.x * 0.21 + swayAt.y * 0.17;
        transformed.xz += vec2(sin(swayPhase), cos(swayPhase * 0.8)) * uSway * position.y * position.y;
        vClose = iState.z;
        #ifndef FINE
          if (iState.z == 1.0) transformed = vec3(0.0); // the fine model stands here
        #endif
        vBase = aBase + iTint * aWeights.x;
        // A resting stone keeps a faint ember so the island hints at what it holds.
        float lit = 0.05 + iState.y * 0.75 + iState.x * 3.4;
        vEmit = iGlow * (aWeights.y * lit + (1.0 - aWeights.y) * iState.x * 0.22);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uGlowGain;
        varying vec3 vBase;
        varying vec3 vEmit;
        varying float vClose;
        ${BAYER_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        float grid = bayer4(gl_FragCoord.xy);
        // Dissolve anything about to block the lens instead of flashing past it.
        if (smoothstep(1.2, 4.5, length(vViewPosition)) < grid) discard;
        // Halfway, the two models share the pixels between them.
        #ifdef FINE
          if (vClose <= grid) discard;
        #else
          if (vClose > grid) discard;
        #endif
        diffuseColor.rgb = vBase;`
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += vEmit * uGlowGain;`
      );
  };
  return material;
}
