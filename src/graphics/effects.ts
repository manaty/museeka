import * as THREE from "three";
import type { Path3D } from "../core/types";
import { samplePathAtTime } from "../core/path";

type TimeUniform = { value: number };

const ADDITIVE = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const;

// Varyings can overshoot their range at triangle edges under MSAA, and pow() of
// a negative is NaN: keep every pow() base below clamped with max().
const OUTPUT_GLSL = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/** Sparks and firefly dust. One ring buffer, animated entirely on the GPU. */
export class ParticleSystem {
  readonly points: THREE.Points;
  private static readonly STRIDE = 12;
  private readonly buffer: THREE.InterleavedBuffer;
  private readonly uniforms: { uTime: TimeUniform; uScale: { value: number } };
  private head = 0;

  constructor(time: TimeUniform, private readonly capacity = 2600) {
    const data = new Float32Array(capacity * ParticleSystem.STRIDE);
    for (let index = 0; index < capacity; index += 1) data[index * ParticleSystem.STRIDE + 9] = -1000; // born long ago
    this.buffer = new THREE.InterleavedBuffer(data, ParticleSystem.STRIDE);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(this.buffer, 3, 0));
    geometry.setAttribute("aVelocity", new THREE.InterleavedBufferAttribute(this.buffer, 3, 3));
    geometry.setAttribute("aColor", new THREE.InterleavedBufferAttribute(this.buffer, 3, 6));
    geometry.setAttribute("aLife", new THREE.InterleavedBufferAttribute(this.buffer, 3, 9)); // birth, lifetime, size
    this.uniforms = { uTime: time, uScale: { value: 600 } };
    this.points = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        ...ADDITIVE,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aVelocity;
          attribute vec3 aColor;
          attribute vec3 aLife;
          uniform float uTime;
          uniform float uScale;
          varying vec3 vColor;
          void main() {
            float age = uTime - aLife.x;
            float t = age / max(aLife.y, 0.001);
            if (t < 0.0 || t > 1.0) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              return;
            }
            // Quick burst that drags to a drift, then curls like embers.
            vec3 p = position + aVelocity * (1.0 - exp(-age * 2.2)) / 2.2;
            p += vec3(sin(age * 2.3 + position.x), 0.0, cos(age * 2.0 + position.z)) * 0.22 * t;
            vec4 view = modelViewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * view;
            gl_PointSize = clamp(aLife.z * (1.0 - t * 0.75) * uScale / -view.z, 1.0, 90.0);
            vColor = aColor * (1.0 - t) * (1.0 - t);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float glow = pow(max(1.0 - d, 0.0), 2.4) + smoothstep(0.28, 0.0, d) * 0.8;
            gl_FragColor = vec4(vColor * glow, 1.0);
            ${OUTPUT_GLSL}
          }
        `
      })
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
  }

  setViewportHeight(pixels: number) {
    this.uniforms.uScale.value = pixels * 0.9;
  }

  emit(position: THREE.Vector3, velocity: THREE.Vector3, color: THREE.Color, intensity: number, life: number, size: number, birth: number) {
    const offset = this.head * ParticleSystem.STRIDE;
    this.buffer.array.set(
      [
        position.x, position.y, position.z,
        velocity.x, velocity.y, velocity.z,
        color.r * intensity, color.g * intensity, color.b * intensity,
        birth, life, size
      ],
      offset
    );
    this.buffer.addUpdateRange(offset, ParticleSystem.STRIDE);
    this.head = (this.head + 1) % this.capacity;
    this.buffer.needsUpdate = true;
  }

  /** Call once per frame, after rendering has consumed the pending ranges. */
  afterRender() {
    this.buffer.clearUpdateRanges();
  }
}

/** Shockwave on the ground at the foot of whatever just sang. */
export class RippleSystem {
  readonly mesh: THREE.InstancedMesh;
  private static readonly CAPACITY = 64;
  private readonly births: THREE.InstancedBufferAttribute;
  private readonly tints: THREE.InstancedBufferAttribute;
  private head = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly rotation = new THREE.Quaternion();

  constructor(time: TimeUniform) {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.births = new THREE.InstancedBufferAttribute(new Float32Array(RippleSystem.CAPACITY).fill(-1000), 1);
    this.tints = new THREE.InstancedBufferAttribute(new Float32Array(RippleSystem.CAPACITY * 3), 3);
    geometry.setAttribute("iBirth", this.births);
    geometry.setAttribute("iTint", this.tints);
    this.mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.ShaderMaterial({
        ...ADDITIVE,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        uniforms: { uTime: time },
        vertexShader: /* glsl */ `
          attribute float iBirth;
          attribute vec3 iTint;
          uniform float uTime;
          varying vec2 vUv2;
          varying vec3 vTint;
          varying float vAge;
          void main() {
            vAge = (uTime - iBirth) / 1.5;
            vUv2 = position.xz;
            vTint = iTint;
            if (vAge < 0.0 || vAge > 1.0) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            float radius = 0.8 + 5.2 * (1.0 - pow(1.0 - vAge, 3.0));
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * radius, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv2;
          varying vec3 vTint;
          varying float vAge;
          void main() {
            float d = length(vUv2);
            float ring = smoothstep(0.1, 0.0, abs(d - 0.88)) + smoothstep(0.9, 0.0, d) * 0.22 * (1.0 - vAge);
            gl_FragColor = vec4(vTint * ring * (1.0 - vAge) * (1.0 - vAge) * 1.3, 1.0);
            ${OUTPUT_GLSL}
          }
        `
      }),
      RippleSystem.CAPACITY
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  emit(position: THREE.Vector3, normal: THREE.Vector3, color: THREE.Color, size: number, birth: number) {
    const slot = this.head;
    this.rotation.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, normal);
    this.matrix.compose(position, this.rotation, new THREE.Vector3(size, size, size));
    this.mesh.setMatrixAt(slot, this.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.births.setX(slot, birth);
    this.births.needsUpdate = true;
    this.tints.setXYZ(slot, color.r, color.g, color.b);
    this.tints.needsUpdate = true;
    this.head = (this.head + 1) % RippleSystem.CAPACITY;
  }
}

/** A shaft of light over every awake object: seen from afar, the song's map. */
export class BeamSystem {
  readonly mesh: THREE.InstancedMesh;
  readonly uniforms: { uReveal: { value: number }; uGlowGain: { value: number } };
  private readonly state: THREE.InstancedBufferAttribute;

  constructor(bases: THREE.Vector3[], colors: THREE.Color[]) {
    const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const tints = new Float32Array(colors.length * 3);
    colors.forEach((color, index) => tints.set([color.r, color.g, color.b], index * 3));
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(bases.length * 2), 2);
    this.state.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("iTint", new THREE.InstancedBufferAttribute(tints, 3));
    geometry.setAttribute("iState", this.state);
    this.uniforms = { uReveal: { value: 0 }, uGlowGain: { value: 1 } };
    this.mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.ShaderMaterial({
        ...ADDITIVE,
        side: THREE.DoubleSide,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 iTint;
          attribute vec2 iState;
          uniform float uReveal;
          varying vec2 vBeam;
          varying vec3 vTint;
          void main() {
            float strength = iState.x * 1.1 + iState.y * (0.1 + uReveal * 0.75);
            if (strength < 0.004) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              return;
            }
            vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec3 toCamera = cameraPosition - base;
            float dist = length(toCamera);
            vec3 side = normalize(vec3(toCamera.z, 0.0, -toCamera.x));
            float height = 5.0 + iState.x * 11.0 + uReveal * iState.y * 17.0;
            float width = 0.5 + iState.x * 0.7 + dist * 0.006;
            vec3 world = base + side * position.x * width + vec3(0.0, position.y * height, 0.0);
            vBeam = vec2(position.x * 2.0, position.y);
            vTint = iTint * strength;
            gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uGlowGain;
          varying vec2 vBeam;
          varying vec3 vTint;
          void main() {
            float across = pow(max(1.0 - abs(vBeam.x), 0.0), 2.2);
            float along = pow(max(1.0 - vBeam.y, 0.0), 1.7) * smoothstep(0.0, 0.05, vBeam.y);
            gl_FragColor = vec4(vTint * across * along * uGlowGain, 1.0);
            ${OUTPUT_GLSL}
          }
        `
      }),
      bases.length
    );
    bases.forEach((base, index) => this.place(index, base));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  place(index: number, base: THREE.Vector3) {
    this.mesh.setMatrixAt(index, new THREE.Matrix4().makeTranslation(base));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  setState(index: number, flash: number, awake: number) {
    this.state.setXY(index, flash, awake);
  }

  commitState() {
    this.state.needsUpdate = true;
  }
}

/** The melody written in the air: the flown part of the path, in note colours. */
export class SongRibbon {
  readonly mesh: THREE.Mesh;
  readonly uniforms: { uHead: { value: number }; uReveal: { value: number } };
  private readonly count: number;
  private readonly duration: number;
  private readonly colors: THREE.BufferAttribute;
  private painted = 0;

  constructor(path: Path3D) {
    this.duration = path.duration;
    this.count = Math.min(2200, Math.max(2, Math.ceil(path.duration * 22)));
    const positions = new Float32Array(this.count * 6);
    const tangents = new Float32Array(this.count * 6);
    const sides = new Float32Array(this.count * 4);
    const indices: number[] = [];
    const samples = Array.from({ length: this.count }, (_, index) => samplePathAtTime(path, (index / (this.count - 1)) * path.duration));
    samples.forEach((point, index) => {
      const before = samples[Math.max(0, index - 1)];
      const after = samples[Math.min(this.count - 1, index + 1)];
      const tangent = new THREE.Vector3(after[0] - before[0], after[1] - before[1], after[2] - before[2]).normalize();
      for (const side of [0, 1]) {
        positions.set(point, (index * 2 + side) * 3);
        tangents.set([tangent.x, tangent.y, tangent.z], (index * 2 + side) * 3);
        sides.set([side * 2 - 1, (index / (this.count - 1)) * path.duration], (index * 2 + side) * 2);
      }
      if (index < this.count - 1) {
        const a = index * 2;
        indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aTangent", new THREE.BufferAttribute(tangents, 3));
    geometry.setAttribute("aSide", new THREE.BufferAttribute(sides, 2));
    this.colors = new THREE.BufferAttribute(new Float32Array(this.count * 6), 3);
    this.colors.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("aColor", this.colors);
    geometry.setIndex(indices);
    this.uniforms = { uHead: { value: 0 }, uReveal: { value: 0 } };
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        ...ADDITIVE,
        side: THREE.DoubleSide,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec3 aTangent;
          attribute vec2 aSide;
          attribute vec3 aColor;
          varying vec3 vColor;
          varying vec2 vSide;
          void main() {
            vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
            vec3 toCamera = cameraPosition - world;
            vec3 across = cross(aTangent, normalize(toCamera));
            across = length(across) > 0.001 ? normalize(across) : vec3(0.0);
            world += across * aSide.x * max(0.1, length(toCamera) * 0.0026);
            vColor = aColor;
            vSide = aSide;
            gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uHead;
          uniform float uReveal;
          varying vec3 vColor;
          varying vec2 vSide;
          void main() {
            float age = uHead - vSide.y;
            if (age < 0.0) discard;
            float soft = pow(max(1.0 - abs(vSide.x), 0.0), 1.4);
            float strength = 0.12 + uReveal * 0.5 + 1.3 * exp(-age * 1.1);
            gl_FragColor = vec4(vColor * soft * strength, 1.0);
            ${OUTPUT_GLSL}
          }
        `
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** Takes over the colours of the same song's ribbon after its flight was bent. */
  repaintFrom(before: SongRibbon) {
    if (before.count !== this.count) return;
    this.colors.copyArray(before.colors.array);
    this.painted = before.painted;
    this.uniforms.uHead.value = before.uniforms.uHead.value;
  }

  /** Has it inked again from the start, in the colour of the next stretch. */
  repaint() {
    this.painted = 0;
  }

  /** Extends the ribbon to `time`, inking the new stretch in `color`. */
  advance(time: number, color: THREE.Color) {
    const target = Math.min(this.count, Math.floor((time / this.duration) * (this.count - 1)) + 2);
    if (target < this.painted) this.painted = target;
    if (target > this.painted) {
      for (let index = this.painted; index < target; index += 1) {
        this.colors.setXYZ(index * 2, color.r, color.g, color.b);
        this.colors.setXYZ(index * 2 + 1, color.r, color.g, color.b);
      }
      this.colors.needsUpdate = true;
      this.painted = target;
    }
    this.uniforms.uHead.value = time;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Wild fireflies drifting over the meadows once the light goes. */
export function createAmbientFireflies(
  anchors: THREE.Vector3[],
  time: TimeUniform
): { points: THREE.Points; uniforms: { uNight: { value: number }; uScale: { value: number } } } {
  const positions = new Float32Array(anchors.length * 3);
  const seeds = new Float32Array(anchors.length);
  anchors.forEach((anchor, index) => {
    positions.set([anchor.x, anchor.y, anchor.z], index * 3);
    seeds[index] = (index * 0.61803398875) % 1;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const uniforms = { uTime: time, uNight: { value: 0 }, uScale: { value: 600 } };
  const points = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      ...ADDITIVE,
      uniforms,
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uTime;
        uniform float uScale;
        varying float vBlink;
        void main() {
          float t = uTime * (0.22 + aSeed * 0.2) + aSeed * 40.0;
          vec3 p = position + vec3(sin(t) * 2.2, sin(t * 1.7) * 0.8, cos(t * 0.8) * 2.2);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(0.34 * uScale / -view.z, 1.5, 26.0);
          vBlink = pow(0.5 + 0.5 * sin(uTime * (0.8 + aSeed) + aSeed * 60.0), 3.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNight;
        varying float vBlink;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float glow = pow(max(1.0 - d, 0.0), 2.6);
          gl_FragColor = vec4(vec3(1.0, 0.82, 0.38) * glow * vBlink * uNight * 1.5, 1.0);
          ${OUTPUT_GLSL}
        }
      `
    })
  );
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, uniforms };
}

export function createGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.12, "rgba(255,255,255,0.75)");
    gradient.addColorStop(0.32, "rgba(255,255,255,0.2)");
    gradient.addColorStop(0.65, "rgba(255,255,255,0.04)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}
