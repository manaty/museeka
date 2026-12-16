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

/**
 * One draw call for every copy of a model. Each instance carries its own tint,
 * note colour and live state: x = flash (the note ringing right now),
 * y = awake (it has sung during this piece and stays softly lit).
 */
export class InstancedField {
  readonly mesh: THREE.InstancedMesh;
  private readonly state: THREE.InstancedBufferAttribute;

  constructor(source: THREE.BufferGeometry, instances: InstanceSpec[], uniforms: FieldUniforms, options: FieldOptions = {}) {
    // Shallow copy: share the (cached) vertex data, own the per-instance data.
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);

    const tints = new Float32Array(instances.length * 3);
    const glows = new Float32Array(instances.length * 3);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(instances.length * 2), 2);
    this.state.setUsage(THREE.DynamicDrawUsage);
    instances.forEach(({ tint, glow = tint }, index) => {
      tints.set([tint.r, tint.g, tint.b], index * 3);
      glows.set([glow.r, glow.g, glow.b], index * 3);
    });
    geometry.setAttribute("iTint", new THREE.InstancedBufferAttribute(tints, 3));
    geometry.setAttribute("iGlow", new THREE.InstancedBufferAttribute(glows, 3));
    geometry.setAttribute("iState", this.state);
    geometry.setAttribute("iDelay", new THREE.InstancedBufferAttribute(Float32Array.from(instances, ({ delay = 0 }) => delay), 1));

    this.mesh = new THREE.InstancedMesh(geometry, createMaterial(uniforms, options.sway ?? 0, options.doubleSided ?? false), instances.length);
    this.mesh.customDepthMaterial = createDepthMaterial(uniforms);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = options.castShadow ?? true;
    this.mesh.receiveShadow = true;
    instances.forEach(({ transform }, index) => this.place(index, transform));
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

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.mesh.dispose();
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

function createMaterial(uniforms: FieldUniforms, sway: number, doubleSided: boolean): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ flatShading: true, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uSway: { value: sway } });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec3 aBase;
        attribute vec2 aWeights;
        attribute vec3 iTint;
        attribute vec3 iGlow;
        attribute vec2 iState;
        uniform float uTime;
        uniform float uSway;
        varying vec3 vBase;
        varying vec3 vEmit;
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
        ${BAYER_GLSL}`
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        // Dissolve anything about to block the lens instead of flashing past it.
        if (smoothstep(1.2, 4.5, length(vViewPosition)) < bayer4(gl_FragCoord.xy)) discard;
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
