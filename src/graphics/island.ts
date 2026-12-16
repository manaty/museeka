import * as THREE from "three";
import { landHeight, summitHeight } from "../core/terrain";
import type { IslandScene, Terrain } from "../core/types";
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
 * Height of the DRAWN ground. Inland it is exactly the gameplay terrain, except
 * that sculpted hollows go on down under the water; near the rim it sinks under
 * an irregular coastline, because the gameplay terrain is a perfect disc and
 * reads as one from the air.
 */
export function surfaceY(x: number, z: number, { terrain }: Pick<IslandScene, "terrain">): number {
  const radial = Math.hypot(x, z) / terrain.radius;
  const coast = 0.99 + softNoise(x * 1.15, z * 1.15) * 0.065;
  const sink = smoothstep(coast - 0.1, coast + 0.34, radial);
  return Math.max(SEABED, landHeight(x, z, terrain)) * (1 - sink) + SEABED * sink;
}

/** Where a rooted object stands. Stones past the shoreline wade, never float or drown. */
export function rootY(x: number, z: number, scene: Pick<IslandScene, "terrain">): number {
  return Math.max(SEA_LEVEL - 0.55, surfaceY(x, z, scene));
}

export function surfaceNormal(x: number, z: number, scene: Pick<IslandScene, "terrain">): THREE.Vector3 {
  const e = 0.8;
  return new THREE.Vector3(
    surfaceY(x - e, z, scene) - surfaceY(x + e, z, scene),
    2 * e,
    surfaceY(x, z - e, scene) - surfaceY(x, z + e, scene)
  ).normalize();
}

/** Ground colour by altitude, when the terrain brings its own. */
function altitudeColors(terrain: Terrain): ((y: number, out: THREE.Color) => THREE.Color) | null {
  const { colors } = terrain;
  if (!colors || colors.length < 2) return null;
  const stops = [...colors].sort((a, b) => a.t - b.t).map(({ t, color }) => ({ t, color: new THREE.Color(color) }));
  const summit = summitHeight(terrain);
  return (y, out) => {
    const t = THREE.MathUtils.clamp((y + 1) / (summit + 1), stops[0].t, stops[stops.length - 1].t);
    const next = Math.max(1, stops.findIndex((stop) => stop.t >= t));
    const [low, high] = [stops[next - 1], stops[next]];
    return out.copy(low.color).lerp(high.color, (t - low.t) / Math.max(0.0001, high.t - low.t));
  };
}

/** Altitude above which the land is bare rock: nothing grows there. */
export function rockLine(terrain: Terrain): number {
  return Math.max(terrain.heightScale * 1.75, summitHeight(terrain) * 0.75);
}

type Painter = (x: number, y: number, z: number, steepness: number, out: THREE.Color) => void;

function groundPainter(terrain: Terrain): Painter {
  const seabed = new THREE.Color("#2d6f78");
  const wetSand = new THREE.Color("#a98d5c");
  const sand = new THREE.Color("#e6cf95");
  const meadow = new THREE.Color("#7fae4c");
  const grass = new THREE.Color("#4c8f4a");
  const deepGrass = new THREE.Color("#2c6b4b");
  const rock = new THREE.Color("#8a8378");
  const cliff = new THREE.Color("#625d5c");
  const chosen = altitudeColors(terrain);
  const bare = rockLine(terrain);

  return (x, y, z, steepness, out) => {
    const patch = softNoise(x * 2.4 + 40, z * 2.4 - 17);
    if (chosen) {
      chosen(y + patch * 0.4, out);
    } else {
      const summit = bare + patch * 2.2;
      out.copy(meadow).lerp(grass, smoothstep(-0.5, 0.55, patch));
      out.lerp(deepGrass, smoothstep(4, 15, y + patch * 2.5) * 0.75);
      out.lerp(rock, Math.max(smoothstep(0.075, 0.15, steepness), smoothstep(summit - 1.5, summit + 1.5, y)));
      out.lerp(cliff, smoothstep(summit + 1, summit + 5, y) * 0.7);
      out.lerp(sand, 1 - smoothstep(1.1, 2.3, y + patch * 0.45));
    }
    out.lerp(wetSand, 1 - smoothstep(SEA_LEVEL - 0.05, SEA_LEVEL + 0.5, y));
    out.lerp(seabed, 1 - smoothstep(SEA_LEVEL - 1.6, SEA_LEVEL - 0.2, y));
  };
}

/** A round part of the island, in metres. */
export type Patch = { x: number; z: number; reach: number };

/** The drawn ground. One mesh serves every land: it is moulded whole, or only where a brush passed. */
export type Ground = {
  mesh: THREE.Mesh;
  shape: (terrain: Terrain, patch?: Patch) => void;
  /** The same heights for the sea shader, which needs to know its own depth. */
  uniforms: { uHeight: { value: THREE.DataTexture }; uMapSize: { value: number } };
};

const CELLS = 190;

export function createGround(): Ground {
  const across = CELLS + 1;
  const geometry = new THREE.PlaneGeometry(1, 1, CELLS, CELLS);
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  const normals = geometry.getAttribute("normal") as THREE.BufferAttribute;
  const colors = new THREE.BufferAttribute(new Float32Array(across * across * 3), 3);
  geometry.setAttribute("color", colors);

  const heights = new Uint16Array(across * across);
  const heightMap = new THREE.DataTexture(heights, across, across, THREE.RedFormat, THREE.HalfFloatType);
  heightMap.minFilter = THREE.LinearFilter;
  heightMap.magFilter = THREE.LinearFilter;
  const uniforms = { uHeight: { value: heightMap }, uMapSize: { value: 1 } };

  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.renderOrder = 0.2; // after the objects standing on it, before the sea

  const color = new THREE.Color();
  const upright = new THREE.Vector3();
  let paint: Painter;

  const shape: Ground["shape"] = (terrain, patch) => {
    // The rock line follows the summit; while a brush is at work it stays where it was.
    if (!patch) paint = groundPainter(terrain);
    const step = (terrain.radius * 2.7) / CELLS;
    uniforms.uMapSize.value = step * across; // heights sit in the middle of the texels
    const cell = (metres: number) => THREE.MathUtils.clamp(Math.round(metres / step + CELLS / 2), 0, CELLS);
    const [west, east] = patch ? [cell(patch.x - patch.reach), cell(patch.x + patch.reach)] : [0, CELLS];
    const [north, south] = patch ? [cell(patch.z - patch.reach), cell(patch.z + patch.reach)] : [0, CELLS];
    const metres = (cells: number) => (cells - CELLS / 2) * step;
    const heightAt = (column: number, row: number) => positions.getY(THREE.MathUtils.clamp(row, 0, CELLS) * across + THREE.MathUtils.clamp(column, 0, CELLS));

    for (let row = north; row <= south; row += 1) {
      for (let column = west; column <= east; column += 1) {
        const index = row * across + column;
        const y = surfaceY(metres(column), metres(row), { terrain });
        positions.setXYZ(index, metres(column), y, metres(row));
        heights[index] = THREE.DataUtils.toHalfFloat(y);
      }
    }
    for (let row = north; row <= south; row += 1) {
      for (let column = west; column <= east; column += 1) {
        const index = row * across + column;
        upright.set(heightAt(column - 1, row) - heightAt(column + 1, row), 2 * step, heightAt(column, row - 1) - heightAt(column, row + 1)).normalize();
        normals.setXYZ(index, upright.x, upright.y, upright.z);
        paint(metres(column), positions.getY(index), metres(row), 1 - upright.y, color);
        colors.setXYZ(index, color.r, color.g, color.b);
      }
    }
    for (const changed of [positions, normals, colors, heightMap]) changed.needsUpdate = true;
  };
  return { mesh, shape, uniforms };
}

export type SeaUniforms = { uDeep: { value: THREE.Color }; uShallow: { value: THREE.Color } };

export function createSea(sky: SkyUniforms, ground: Ground): { mesh: THREE.Mesh; uniforms: SeaUniforms } {
  const uniforms = {
    ...sky,
    ...ground.uniforms,
    uDeep: { value: new THREE.Color() },
    uShallow: { value: new THREE.Color() },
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
        // Haze lies low over the water: looking down crosses little of it.
        float haze = dist * (1.0 - 0.85 * view.y * view.y);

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
        water = mix(water, mix(uMid, uHorizon, 0.4) * 0.8, 0.14 + 0.34 * smoothstep(30.0, 260.0, haze));
        vec3 color = mix(water, skyGradient(normalize(reflected)), fresnel * 0.85);

        float glint = pow(max(dot(normalize(reflected), uSunDir), 0.0), 420.0);
        color += (uSunGlow + vec3(0.35, 0.3, 0.22)) * glint * 1.5 * uDisc;

        // Two foam lines lapping at the beach, broken up by the same waves.
        float lap = depth + slope.x * 2.2 + sin(uTime * 0.55 + vWorld.x * 0.06 + vWorld.z * 0.05) * 0.14;
        float foam = smoothstep(0.3, 0.02, lap) + smoothstep(0.09, 0.0, abs(lap - 0.72)) * 0.4;
        color = mix(color, uHorizon * 0.55 + vec3(0.4), clamp(foam, 0.0, 1.0) * 0.62 * step(0.0, depth));

        // Dissolve into the sky itself so there is no horizon seam.
        vec3 away = normalize(vec3(-view.x, 0.0, -view.z));
        color = mix(color, skyGradient(away), smoothstep(140.0, 620.0, haze));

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
