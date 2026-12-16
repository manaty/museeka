import * as THREE from "three";
import type { IslandScene } from "../core/types";
import { groundY } from "./terrain";
import { SKY_GLSL, type SkyUniforms } from "./sky";

export const SEA_LEVEL = -0.42;
const SEABED = -4;

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Cheap, smooth, deterministic 2D noise in roughly [-1, 1]. */
export function softNoise(x: number, z: number): number {
  return (
    Math.sin(x * 0.071 + Math.sin(z * 0.053) * 1.7) * 0.5 +
    Math.sin(z * 0.087 - Math.sin(x * 0.041) * 2.1) * 0.3 +
    Math.sin((x + z) * 0.173 + 1.3) * 0.2
  );
}

/**
 * Height of the DRAWN ground. Inland it is exactly the gameplay terrain; near
 * the rim it sinks under an irregular coastline, because the gameplay terrain
 * is a perfect disc and reads as one from the air.
 */
export function surfaceY(x: number, z: number, scene: IslandScene): number {
  const radius = scene.terrain.radius;
  const radial = Math.hypot(x, z) / radius;
  const coast = 0.99 + softNoise(x * 1.15, z * 1.15) * 0.065;
  const sink = smoothstep(coast - 0.1, coast + 0.34, radial);
  return groundY(x, z, scene) * (1 - sink) + SEABED * sink;
}

/** Where a rooted object stands. Stones past the shoreline wade, never float or drown. */
export function rootY(x: number, z: number, scene: IslandScene): number {
  return Math.max(SEA_LEVEL - 0.55, surfaceY(x, z, scene));
}

export function surfaceNormal(x: number, z: number, scene: IslandScene): THREE.Vector3 {
  const e = 0.8;
  return new THREE.Vector3(
    surfaceY(x - e, z, scene) - surfaceY(x + e, z, scene),
    2 * e,
    surfaceY(x, z - e, scene) - surfaceY(x, z + e, scene)
  ).normalize();
}

export function createIsland(scene: IslandScene): THREE.Mesh {
  const size = scene.terrain.radius * 2.7;
  const geometry = new THREE.PlaneGeometry(size, size, 190, 190);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);

  const seabed = new THREE.Color("#2d6f78");
  const wetSand = new THREE.Color("#a98d5c");
  const sand = new THREE.Color("#e6cf95");
  const meadow = new THREE.Color("#7fae4c");
  const grass = new THREE.Color("#4c8f4a");
  const deepGrass = new THREE.Color("#2c6b4b");
  const rock = new THREE.Color("#8a8378");
  const cliff = new THREE.Color("#625d5c");
  const color = new THREE.Color();

  for (let index = 0; index < positions.count; index += 1) {
    const x = positions.getX(index);
    const z = positions.getZ(index);
    const y = surfaceY(x, z, scene);
    positions.setY(index, y);

    const patch = softNoise(x * 2.4 + 40, z * 2.4 - 17);
    const slope = 1 - surfaceNormal(x, z, scene).y;
    const summit = scene.terrain.heightScale * 1.75 + patch * 2.2;

    color.copy(meadow).lerp(grass, smoothstep(-0.5, 0.55, patch));
    color.lerp(deepGrass, smoothstep(4, 15, y + patch * 2.5) * 0.75);
    color.lerp(rock, Math.max(smoothstep(0.075, 0.15, slope), smoothstep(summit - 1.5, summit + 1.5, y)));
    color.lerp(cliff, smoothstep(summit + 1, summit + 5, y) * 0.7);
    color.lerp(sand, 1 - smoothstep(1.1, 2.3, y + patch * 0.45));
    color.lerp(wetSand, 1 - smoothstep(SEA_LEVEL - 0.05, SEA_LEVEL + 0.5, y));
    color.lerp(seabed, 1 - smoothstep(SEA_LEVEL - 1.6, SEA_LEVEL - 0.2, y));
    colors.set([color.r, color.g, color.b], index * 3);
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const island = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  island.receiveShadow = true;
  island.castShadow = true;
  island.renderOrder = 0.2; // after the objects standing on it, before the sea
  return island;
}

/** Ground height baked to a texture so the sea shader knows its own depth. */
function bakeHeightMap(scene: IslandScene, size: number): THREE.DataTexture {
  const resolution = 256;
  const data = new Uint16Array(resolution * resolution);
  for (let row = 0; row < resolution; row += 1) {
    for (let column = 0; column < resolution; column += 1) {
      const x = ((column + 0.5) / resolution - 0.5) * size;
      const z = ((row + 0.5) / resolution - 0.5) * size;
      data[row * resolution + column] = THREE.DataUtils.toHalfFloat(surfaceY(x, z, scene));
    }
  }
  const texture = new THREE.DataTexture(data, resolution, resolution, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export type SeaUniforms = { uDeep: { value: THREE.Color }; uShallow: { value: THREE.Color } };

export function createSea(scene: IslandScene, sky: SkyUniforms): { mesh: THREE.Mesh; uniforms: SeaUniforms } {
  const mapSize = scene.terrain.radius * 2.7;
  const uniforms = {
    ...sky,
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
    uHeight: { value: bakeHeightMap(scene, mapSize) },
    uMapSize: { value: mapSize },
    uSeaLevel: { value: SEA_LEVEL }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform sampler2D uHeight;
      uniform float uMapSize;
      uniform float uSeaLevel;
      varying vec3 vWorld;

      float hash(vec2 p) {
        p = fract(p * vec2(0.1031, 0.1030));
        p += dot(p, p.yx + 33.33);
        return fract((p.x + p.y) * p.x);
      }

      // Value noise with its gradient: the sea only needs slopes, not heights.
      vec2 noiseSlope(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        vec2 du = 6.0 * f * (1.0 - f);
        float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0));
        return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
      }

      vec2 waveSlope(vec2 p, float t, float dist) {
        mat2 turn = mat2(0.8, -0.6, 0.6, 0.8);
        vec2 slope = noiseSlope(p * vec2(0.09, 0.14) + vec2(t * 0.16, t * 0.07)) * 0.1;
        slope += noiseSlope(turn * p * 0.31 - vec2(t * 0.3, 0.0)) * 0.1 * smoothstep(420.0, 60.0, dist);
        slope += noiseSlope(p * 0.95 + vec2(0.0, t * 0.75)) * 0.11 * smoothstep(170.0, 20.0, dist);
        return slope / (1.0 + dist * 0.006);
      }

      void main() {
        vec3 toCamera = cameraPosition - vWorld;
        float dist = length(toCamera);
        vec3 view = toCamera / dist;

        vec2 uv = vWorld.xz / uMapSize + 0.5;
        bool mapped = all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
        float depth = mapped ? uSeaLevel - texture2D(uHeight, uv).r : 4.0;

        // Finer ripples drop out with distance: sub-pixel waves only shimmer.
        vec2 slope = waveSlope(vWorld.xz, uTime, dist);
        vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));

        float fresnel = 0.03 + 0.97 * pow(1.0 - clamp(dot(normal, view), 0.0, 1.0), 5.0);
        vec3 reflected = reflect(-view, normal);
        reflected.y = abs(reflected.y);
        vec3 water = mix(uShallow, uDeep, smoothstep(0.1, 3.2, depth));
        // Haze picks up the sky's own colour, so wave troughs never go inky.
        water = mix(water, mix(uMid, uHorizon, 0.4) * 0.8, 0.14 + 0.34 * smoothstep(30.0, 260.0, dist));
        vec3 color = mix(water, skyGradient(normalize(reflected)), fresnel * 0.85);

        float glint = pow(max(dot(normalize(reflected), uSunDir), 0.0), 420.0);
        color += (uSunGlow + vec3(0.35, 0.3, 0.22)) * glint * 1.5 * uDisc;

        // Two foam lines lapping at the beach, broken up by the same waves.
        float lap = depth + slope.x * 2.2 + sin(uTime * 0.55 + vWorld.x * 0.06 + vWorld.z * 0.05) * 0.14;
        float foam = smoothstep(0.3, 0.02, lap) + smoothstep(0.09, 0.0, abs(lap - 0.72)) * 0.4;
        color = mix(color, uHorizon * 0.55 + vec3(0.4), clamp(foam, 0.0, 1.0) * 0.62 * step(0.0, depth));

        // Dissolve into the sky itself so there is no horizon seam.
        vec3 away = normalize(vec3(-view.x, 0.0, -view.z));
        color = mix(color, skyGradient(away), smoothstep(140.0, 620.0, dist));

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1400, 64), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = SEA_LEVEL;
  mesh.renderOrder = 0.4;
  return { mesh, uniforms };
}
