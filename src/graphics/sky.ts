import * as THREE from "three";
import type { Mood } from "./palette";

/** Uniforms shared by every shader that needs to agree on the sky (dome, sea). */
export type SkyUniforms = {
  uZenith: { value: THREE.Color };
  uMid: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uSunGlow: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uStars: { value: number };
  uDisc: { value: number };
  uTime: { value: number };
};

export function createSkyUniforms(): SkyUniforms {
  return {
    uZenith: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uSunGlow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uStars: { value: 0 },
    uDisc: { value: 1 },
    uTime: { value: 0 }
  };
}

export function applyMoodToSky(uniforms: SkyUniforms, mood: Mood, lightDirection: THREE.Vector3) {
  uniforms.uZenith.value.copy(mood.zenith);
  uniforms.uMid.value.copy(mood.mid);
  uniforms.uHorizon.value.copy(mood.horizon);
  uniforms.uSunGlow.value.copy(mood.sunGlow);
  uniforms.uSunDir.value.copy(lightDirection);
  uniforms.uStars.value = mood.stars;
  uniforms.uDisc.value = mood.disc;
}

export const SKY_GLSL = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  uniform vec3 uSunDir;
  uniform float uDisc;

  vec3 skyGradient(vec3 dir) {
    float y = max(dir.y, 0.0);
    vec3 color = mix(uHorizon, uMid, smoothstep(0.0, 0.24, y));
    color = mix(color, uZenith, smoothstep(0.1, 0.72, y));
    float sun = max(dot(dir, uSunDir), 0.0);
    return color + uSunGlow * uDisc * (pow(sun, 7.0) * 0.22 + pow(sun, 90.0) * 0.5);
  }
`;

export function createSkyDome(uniforms: SkyUniforms): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 clip = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      uniform float uStars;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = skyGradient(dir);

        float disc = smoothstep(0.9988, 0.9992, dot(dir, uSunDir));
        color = mix(color, uSunGlow * 0.7 + vec3(1.0, 0.86, 0.62), disc * uDisc);

        if (uStars > 0.01 && dir.y > 0.0) {
          vec3 grid = dir * 110.0;
          vec3 cell = floor(grid);
          float seed = hash(cell);
          if (seed > 0.968) {
            vec3 center = cell + 0.3 + 0.4 * vec3(hash(cell + 1.7), hash(cell + 4.1), hash(cell + 8.3));
            float spot = smoothstep(0.34, 0.0, length(grid - center));
            float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + seed * 3.0) + seed * 900.0);
            color += vec3(0.85, 0.92, 1.0) * spot * twinkle * uStars * smoothstep(0.01, 0.16, dir.y);
          }
        }

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), material);
  dome.frustumCulled = false;
  dome.renderOrder = 0.6; // last of the opaque pass: only where nothing else is
  return dome;
}
