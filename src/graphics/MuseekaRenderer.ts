import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { IslandScene, Path3D, SoundField, SoundObjectVisual, Transform } from "../core/types";
import { samplePathAtTime } from "../core/path";
import type { FreeFlyStart, RuntimeSnapshot } from "../runtime/MuseekaRuntime";
import { buildCameraRail, sampleCameraRail, type CameraRail } from "./cameraRail";
import { BeamSystem, createAmbientFireflies, createGlowTexture, ParticleSystem, RippleSystem, SongRibbon } from "./effects";
import { InstancedField, type FieldOptions, type FieldUniforms, type InstanceSpec } from "./InstancedField";
import { createIsland, createSea, rootY, SEA_LEVEL, softNoise, surfaceNormal, surfaceY, type SeaUniforms } from "./island";
import { grassGeometry, modelGeometry, type ModelId } from "./models";
import { createMood, DAY_MOOD, duskMood, glowColorFor, type Mood } from "./palette";
import { applyMoodToSky, createSkyDome, createSkyUniforms } from "./sky";
import { groundY } from "./terrain";

export type RendererOptions = {
  /** Cinematic: dusk-to-night light, bloom, adaptive quality. Off in the Studio. */
  cinematic?: boolean;
  reducedMotion?: boolean;
};

export type CameraShot = "intro" | "follow" | "finale";

type Singer = {
  field: InstancedField;
  slot: number;
  color: THREE.Color;
  base: THREE.Vector3;
  top: number;
  flash: number;
  awake: number;
};

type Orbit = { bearing: number; swing: number; radius: number; height: number; lookHeight: number; speed: number };

type Cloud = { group: THREE.Group; baseX: number; drift: number };

const GROUND_ROOTED_MODELS = new Set<ModelId>(["flower", "tree", "rock", "statue", "arch", "crab", "crystal", "temple", "waterfall"]);

const FIREFLY_COLOR = new THREE.Color("#ffdf8a");
/** The sun sets over this bearing; the intro looks towards it. */
const SUN_BEARING = -0.6;
const FREE_FLY_MOOD = 0.6;
const IDLE_MOOD = 0.04;
/** Starts at `DESKTOP_QUALITY` or `TOUCH_QUALITY` and steps down if frames run long. */
const QUALITY = [
  { pixelRatio: 0.75, samples: 0, bloom: false },
  { pixelRatio: 1, samples: 0, bloom: true },
  { pixelRatio: 1, samples: 2, bloom: true },
  { pixelRatio: 1.5, samples: 4, bloom: true }
] as const;
const DESKTOP_QUALITY = 3;
const TOUCH_QUALITY = 2;
const STUDIO_PIXEL_RATIO = 2;

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Frame-rate independent smoothing factor. */
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class MuseekaRenderer {
  private readonly container: HTMLElement;
  private readonly scene: IslandScene;
  private readonly cinematic: boolean;
  private readonly reducedMotion: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene3d = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 2000);
  private readonly fog = new THREE.Fog("#ffffff", 130, 620);

  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private composerSamples = -1;
  private quality: number;
  private slowTime = 0;
  private sampledTime = 0;

  private readonly time = { value: 0 };
  private lastFrameAt = performance.now();
  private readonly sky = createSkyUniforms();
  private readonly fieldUniforms: FieldUniforms = { uTime: this.time, uGlowGain: { value: 1 } };
  private seaUniforms!: SeaUniforms;
  private readonly hemisphere = new THREE.HemisphereLight();
  private readonly keyLight = new THREE.DirectionalLight();
  private readonly lightDirection = new THREE.Vector3();
  private readonly mood: Mood = createMood();
  private moodProgress = IDLE_MOOD;
  private shadowProgress = -1;
  /** Compass bearing of the current song on the island, and of the moon facing it. */
  private songBearing = 0;
  private moonBearing = 0;

  private readonly singers = new Map<string, Singer>();
  private readonly fields: InstancedField[] = [];
  private beams!: BeamSystem;
  private readonly particles = new ParticleSystem(this.time);
  private readonly ripples = new RippleSystem(this.time);
  private ribbon: SongRibbon | null = null;
  private ambient!: ReturnType<typeof createAmbientFireflies>;
  private readonly cloudMaterial = new THREE.MeshLambertMaterial({ flatShading: true, emissiveIntensity: 0.4 });
  private clouds: Cloud[] = [];

  private readonly avatar = new THREE.Group();
  private readonly avatarLight = new THREE.PointLight("#ffdf8a", 60, 30, 1.8);
  private readonly avatarColor = FIREFLY_COLOR.clone();
  private avatarHalo!: THREE.Sprite;
  private avatarPulse = 0;
  private readonly lastAvatarPosition = new THREE.Vector3(Number.NaN, 0, 0);

  private readonly pathGroup = new THREE.Group();
  private readonly fieldGroup = new THREE.Group();
  private debug = false;
  private selectedPathId: string;

  private shot: CameraShot = "follow";
  private shotKey = "";
  private shotStartedAt = 0;
  private shotDuration = 0;
  private readonly shotFrom = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  private readonly pose = { position: new THREE.Vector3(110, 40, 110), target: new THREE.Vector3(0, 8, 0) };
  private readonly goal = { position: new THREE.Vector3(), target: new THREE.Vector3() };
  private readonly rails = new Map<string, CameraRail>();
  private readonly railSample = new Float32Array(6);
  private readonly followOffset = new THREE.Vector3();
  private lastPathTime = 0;
  private reveal = 0;

  constructor(container: HTMLElement, scene: IslandScene, options: RendererOptions = {}) {
    this.container = container;
    this.scene = scene;
    this.cinematic = options.cinematic ?? false;
    this.reducedMotion = options.reducedMotion ?? false;
    this.selectedPathId = scene.settings.defaultPathId;
    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.quality = coarsePointer ? TOUCH_QUALITY : DESKTOP_QUALITY;

    // The cinematic path antialiases in its own render target instead.
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.cinematic, alpha: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping; // keeps note colours true to their hue
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false; // nothing that casts moves; refreshed as the light does
    this.container.appendChild(this.renderer.domElement);

    this.scene3d.fog = this.fog;
    this.createLights();
    this.scene3d.add(createSkyDome(this.sky));
    const sea = createSea(scene, { ...this.sky, uTime: this.time });
    this.seaUniforms = sea.uniforms;
    this.scene3d.add(createIsland(scene), sea.mesh);
    this.createClouds();
    this.createProps();
    this.createSoundObjects();
    this.createAvatar();
    this.scene3d.add(this.ripples.mesh, this.particles.points, this.beams.mesh, this.pathGroup, this.fieldGroup);
    this.rebuildPath();
    this.createDebugFields();
    this.setDebug(false);
    this.applyMood();
    this.resize();
    window.addEventListener("resize", this.resize);
  }

  // ─── Public API ────────────────────────────────────────────────────────

  setSelectedPath(pathId: string) {
    this.selectedPathId = pathId;
    this.rebuildPath();
    this.restartSong();
  }

  /** Puts every stone back to sleep and lifts the pen off the ribbon. */
  restartSong() {
    for (const singer of this.singers.values()) {
      singer.flash = 0;
      singer.awake = 0;
    }
    this.lastPathTime = 0;
    this.lastAvatarPosition.x = Number.NaN;
    this.avatarColor.copy(FIREFLY_COLOR);
    this.ribbon?.advance(0, FIREFLY_COLOR);
  }

  setDebug(debug: boolean) {
    this.debug = debug;
    this.pathGroup.visible = debug;
    this.fieldGroup.visible = debug;
  }

  setShot(shot: CameraShot) {
    this.shot = shot;
  }

  setIntroCamera(active: boolean) {
    this.setShot(active ? "intro" : "follow");
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  render(snapshot: RuntimeSnapshot) {
    const now = performance.now();
    const elapsed = (now - this.lastFrameAt) / 1000;
    this.lastFrameAt = now;
    const dt = Math.min(0.1, elapsed);
    this.time.value += dt;
    this.sky.uTime.value = this.time.value;

    this.adaptQuality(elapsed);
    this.updateMood(snapshot, dt);
    this.updateClouds(dt);
    this.updateAvatar(snapshot, dt);
    this.updateSingers(snapshot, dt);
    this.updateCamera(snapshot, dt);

    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene3d, this.camera);
    this.particles.afterRender();
  }

  raycastToTerrain(ndcX: number, ndcY: number): [number, number, number] | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const { origin, direction } = raycaster.ray;
    if (Math.abs(direction.y) < 0.0001) return null;
    // Approximate intersection with island surface using groundY iteration
    let t = (0.5 - origin.y) / direction.y;
    if (t < 0) t = 50;
    for (let iter = 0; iter < 8; iter += 1) {
      const ground = groundY(origin.x + direction.x * t, origin.z + direction.z * t, this.scene);
      const newT = (ground - origin.y) / direction.y;
      if (newT <= 0 || Math.abs(newT - t) < 0.05) {
        t = newT > 0 ? newT : t;
        break;
      }
      t = newT;
    }
    const point: [number, number, number] = [origin.x + direction.x * t, origin.y + direction.y * t, origin.z + direction.z * t];
    return point.every(Number.isFinite) ? point : null;
  }

  dispose() {
    window.removeEventListener("resize", this.resize);
    this.scene3d.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.Line) {
        child.geometry.dispose();
        for (const material of [child.material].flat()) material.dispose();
      }
    });
    this.composer?.dispose();
    this.renderer.dispose();
    this.container.replaceChildren();
  }

  // ─── Frame ─────────────────────────────────────────────────────────────

  private updateMood(snapshot: RuntimeSnapshot, dt: number) {
    if (!this.cinematic) return;
    let target = IDLE_MOOD;
    if (this.shot !== "intro") {
      if (snapshot.mode === "freefly") target = Math.max(FREE_FLY_MOOD, Math.min(this.moodProgress, 0.85));
      else target = snapshot.duration > 0 ? Math.min(1, snapshot.time / snapshot.duration) : IDLE_MOOD;
    }
    // Between songs the sky runs back from night to gold: a time-lapse dawn.
    const maxStep = 0.28 * dt;
    this.moodProgress += THREE.MathUtils.clamp(target - this.moodProgress, -maxStep, maxStep);
    this.applyMood();
  }

  private applyMood() {
    const mood = this.cinematic ? duskMood(this.moodProgress, this.mood) : DAY_MOOD;
    const elevation = THREE.MathUtils.degToRad(mood.lightElevation);
    // One light plays both parts: it sets as the sun and, dark for a moment at
    // mid-piece, comes back up elsewhere as the moon.
    const night = this.cinematic && this.moodProgress >= 0.5;
    if (!night) this.moonBearing = this.songBearing + Math.PI;
    const bearing = night ? this.moonBearing : SUN_BEARING;
    this.lightDirection.set(Math.sin(bearing) * Math.cos(elevation), Math.sin(elevation), Math.cos(bearing) * Math.cos(elevation));
    applyMoodToSky(this.sky, mood, this.lightDirection);
    this.fog.color.copy(mood.horizon).lerp(mood.mid, 0.35);
    this.hemisphere.color.copy(mood.hemiSky);
    this.hemisphere.groundColor.copy(mood.hemiGround);
    this.hemisphere.intensity = mood.hemiIntensity;
    this.keyLight.color.copy(mood.light);
    this.keyLight.intensity = mood.lightIntensity;
    this.keyLight.position.copy(this.lightDirection).multiplyScalar(220);
    this.seaUniforms.uDeep.value.copy(mood.seaDeep);
    this.seaUniforms.uShallow.value.copy(mood.seaShallow);
    this.cloudMaterial.color.copy(mood.cloud);
    this.cloudMaterial.emissive.copy(mood.cloud);
    this.fieldUniforms.uGlowGain.value = mood.glow;
    this.beams.uniforms.uGlowGain.value = mood.glow;
    this.ambient.uniforms.uNight.value = THREE.MathUtils.smoothstep(mood.stars, 0.05, 0.7);
    this.avatarLight.intensity = mood.glow * 24;
    if (Math.abs(this.moodProgress - this.shadowProgress) > 0.004) {
      this.shadowProgress = this.moodProgress;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private updateClouds(dt: number) {
    const wrapDistance = this.scene.terrain.radius * 3;
    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.drift * dt;
      if (cloud.group.position.x > cloud.baseX + wrapDistance) cloud.group.position.x = cloud.baseX - wrapDistance;
    }
  }

  private updateAvatar(snapshot: RuntimeSnapshot, dt: number) {
    const visible = snapshot.mode === "path" && this.shot === "follow";
    this.avatar.visible = visible;
    this.avatarPulse *= Math.exp(-dt * 5);
    if (!visible) {
      this.lastAvatarPosition.x = Number.NaN;
      return;
    }

    const [px, py, pz] = snapshot.player.position;
    this.avatar.position.set(px, py + Math.sin(this.time.value * 4) * 0.12, pz);
    this.avatar.scale.setScalar(1 + this.avatarPulse * 0.55);
    this.avatarColor.lerp(FIREFLY_COLOR, damp(0.7, dt));
    (this.avatarHalo.material as THREE.SpriteMaterial).color.copy(this.avatarColor);
    this.avatarLight.color.copy(this.avatarColor).lerp(FIREFLY_COLOR, 0.5);

    if (snapshot.time < this.lastPathTime - 0.05) this.restartSong();
    this.lastPathTime = snapshot.time;
    this.ribbon?.advance(snapshot.time, this.avatarColor);

    // Dust is laid by distance, not by frame, so it is even at any frame rate.
    if (Number.isFinite(this.lastAvatarPosition.x)) {
      const travel = this.avatar.position.distanceTo(this.lastAvatarPosition);
      const count = travel > 25 ? 0 : Math.min(8, Math.ceil(travel / 0.4));
      const spot = new THREE.Vector3();
      const drift = new THREE.Vector3();
      for (let index = 0; index < count; index += 1) {
        spot.lerpVectors(this.lastAvatarPosition, this.avatar.position, (index + Math.random()) / count);
        drift.set(Math.random() - 0.5, Math.random() * 0.7 - 0.5, Math.random() - 0.5).multiplyScalar(1.5);
        this.particles.emit(spot, drift, this.avatarColor, 0.75, 0.9 + Math.random() * 1.1, 0.35 + Math.random() * 0.4, this.time.value);
      }
    }
    this.lastAvatarPosition.copy(this.avatar.position);
  }

  private updateSingers(snapshot: RuntimeSnapshot, dt: number) {
    for (const event of snapshot.notes) {
      const singer = this.singers.get(event.objectId);
      if (singer) this.sing(singer);
    }
    const active = new Set(snapshot.activeObjects);
    const decay = Math.exp(-dt * 2.1);
    let index = 0;
    for (const [id, singer] of this.singers) {
      singer.flash *= decay;
      if (singer.flash < 0.002) singer.flash = 0;
      // Being approached is worth a hint of light; only a real note ignites.
      const flash = Math.max(singer.flash, active.has(id) ? 0.2 : 0);
      singer.field.setState(singer.slot, flash, singer.awake);
      this.beams.setState(index, singer.flash, singer.awake);
      index += 1;
    }
    for (const field of this.fields) field.commitState();
    this.beams.commitState();

    this.reveal += ((this.shot === "finale" ? 1 : 0) - this.reveal) * damp(0.9, dt);
    this.beams.uniforms.uReveal.value = this.reveal;
    if (this.ribbon) this.ribbon.uniforms.uReveal.value = this.reveal;
  }

  private sing(singer: Singer) {
    singer.flash = 1;
    singer.awake = 1;
    this.avatarColor.copy(singer.color);
    this.avatarPulse = 1;
    const at = this.time.value;
    this.ripples.emit(
      new THREE.Vector3(singer.base.x, Math.max(singer.base.y, SEA_LEVEL) + 0.22, singer.base.z),
      singer.base.y < SEA_LEVEL ? new THREE.Vector3(0, 1, 0) : surfaceNormal(singer.base.x, singer.base.z, this.scene),
      singer.color,
      at
    );
    const origin = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    for (let index = 0; index < 22; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.5 + Math.random() * 4.5;
      origin.set(singer.base.x, singer.base.y + singer.top * (0.5 + Math.random() * 0.5), singer.base.z);
      velocity.set(Math.cos(angle) * spread, 2.5 + Math.random() * 7, Math.sin(angle) * spread);
      this.particles.emit(origin, velocity, singer.color, 1.5, 1 + Math.random() * 1.3, 0.3 + Math.random() * 0.45, at);
    }
  }

  // ─── Camera ────────────────────────────────────────────────────────────

  private updateCamera(snapshot: RuntimeSnapshot, dt: number) {
    const freefly = snapshot.mode === "freefly" && this.shot === "follow";
    const key = freefly ? "freefly" : `${this.shot}:${this.shot === "follow" ? this.selectedPathId : ""}`;
    if (key !== this.shotKey) {
      // Every change of shot flies there from wherever the camera is now.
      const first = this.shotKey === "";
      this.shotKey = key;
      this.shotStartedAt = this.time.value;
      this.shotDuration = first || this.reducedMotion ? 0 : freefly ? 1.8 : this.shot === "finale" ? 6 : 3.4;
      this.shotFrom.position.copy(this.pose.position);
      this.shotFrom.target.copy(this.pose.target);
      this.followOffset.set(0, 0, 0);
    }

    if (freefly) this.aimFreeFly(snapshot);
    else if (this.shot === "intro") this.aimOrbit({ bearing: SUN_BEARING + Math.PI + 0.45, swing: 0.2, radius: 160, height: 26, lookHeight: 19, speed: 0.06 });
    else if (this.shot === "finale") this.aimOrbit({ bearing: this.songBearing - 0.3, swing: 0.45, radius: 142, height: 42, lookHeight: 12, speed: 0.045 });
    else this.aimFollow(snapshot, dt);

    const progress = this.shotDuration > 0 ? Math.min(1, (this.time.value - this.shotStartedAt) / this.shotDuration) : 1;
    const k = easeInOut(progress);
    this.pose.position.lerpVectors(this.shotFrom.position, this.goal.position, k);
    this.pose.target.lerpVectors(this.shotFrom.target, this.goal.target, k);
    if (progress < 1) {
      const floor = surfaceY(this.pose.position.x, this.pose.position.z, this.scene) + 3;
      if (this.pose.position.y < floor) this.pose.position.y = floor;
    }
    this.camera.position.copy(this.pose.position);
    this.camera.lookAt(this.pose.target);
  }

  /** Slow swing around a bearing, with the sun or moon on the far side. */
  private aimOrbit({ bearing, swing, radius, height, lookHeight, speed }: Orbit) {
    const angle = bearing + (this.reducedMotion ? 0 : Math.sin((this.time.value - this.shotStartedAt) * speed) * swing);
    // Portrait screens are narrow: step back, but not so far the haze wins.
    const fit = radius * THREE.MathUtils.clamp(1.1 / this.camera.aspect, 1, 1.6);
    this.goal.position.set(Math.sin(angle) * fit, height * (fit / radius), Math.cos(angle) * fit);
    this.goal.target.set(0, lookHeight, 0);
  }

  /** Where the camera is and faces now, pulled in over the island if it is out at sea. */
  getFlightStart(): FreeFlyStart {
    const { position, target } = this.pose;
    const shore = this.scene.terrain.radius * 0.85;
    const distance = Math.hypot(position.x, position.z);
    const scale = distance > shore ? shore / distance : 1;
    const x = position.x * scale;
    const z = position.z * scale;
    const y = THREE.MathUtils.clamp(position.y, surfaceY(x, z, this.scene) + 7, surfaceY(x, z, this.scene) + 16);
    return { position: [x, y, z], yaw: Math.atan2(target.x - position.x, -(target.z - position.z)), pitch: -0.2 };
  }

  private aimFreeFly(snapshot: RuntimeSnapshot) {
    const yaw = snapshot.freeFlyYaw ?? 0;
    const pitch = snapshot.freeFlyPitch ?? 0;
    const cosPitch = Math.cos(pitch);
    this.goal.position.set(...snapshot.player.position);
    this.goal.target
      .set(Math.sin(yaw) * cosPitch, Math.sin(pitch), -Math.cos(yaw) * cosPitch)
      .multiplyScalar(20)
      .add(this.goal.position);
  }

  private aimFollow(snapshot: RuntimeSnapshot, dt: number) {
    const rail = this.railFor(this.selectedPathId);
    if (!rail) return;
    sampleCameraRail(rail, snapshot.time, this.railSample);
    const [cx, cy, cz, fx, fy, fz] = this.railSample;
    this.goal.position.set(cx, cy, cz);
    // Lean gently towards the firefly itself when it darts off the rail's focus.
    const [px, py, pz] = snapshot.player.position;
    this.followOffset.lerp(new THREE.Vector3(px - fx, py - fy, pz - fz).multiplyScalar(0.35), damp(2.2, dt));
    this.goal.target.set(fx, fy + 0.8, fz).add(this.followOffset);
  }

  private railFor(pathId: string): CameraRail | null {
    let rail = this.rails.get(pathId);
    if (!rail) {
      const path = this.scene.paths.find((candidate) => candidate.id === pathId) ?? this.scene.paths[0];
      if (!path) return null;
      rail = buildCameraRail(path, (x, z) => Math.max(SEA_LEVEL, surfaceY(x, z, this.scene)));
      this.rails.set(pathId, rail);
    }
    return rail;
  }

  // ─── Quality ───────────────────────────────────────────────────────────

  /** Steps down, never up: oscillating between two looks is worse than either. */
  private adaptQuality(elapsed: number) {
    if (!this.cinematic || this.quality === 0 || elapsed > 0.5) return;
    if (this.time.value < 1.5) return; // shader compilation, first uploads
    this.sampledTime += elapsed;
    if (elapsed > 1 / 48) this.slowTime += elapsed;
    if (this.sampledTime < 2) return;
    const mostlySlow = this.slowTime / this.sampledTime > 0.4;
    this.slowTime = 0;
    this.sampledTime = 0;
    if (mostlySlow) {
      this.quality -= 1;
      this.resize();
    }
  }

  private resize = () => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const { pixelRatio, samples, bloom } = QUALITY[this.quality];
    const ratio = Math.min(window.devicePixelRatio, this.cinematic ? pixelRatio : STUDIO_PIXEL_RATIO);
    this.camera.aspect = width / height;
    this.camera.fov = this.camera.aspect < 0.8 ? 66 : 55;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.particles.setViewportHeight(height * ratio);
    this.ambient.uniforms.uScale.value = height * ratio;

    if (!this.cinematic) return;
    if (this.composerSamples !== samples) this.createComposer(samples);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(width, height);
    if (this.bloom) {
      this.bloom.enabled = bloom;
      this.bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
    }
  };

  private createComposer(samples: number) {
    this.composer?.dispose();
    this.bloom?.dispose();
    this.composerSamples = samples;
    // 32-bit HDR: half the bandwidth of RGBA16F, which is what MSAA costs on
    // integrated GPUs. Nothing here reads destination alpha.
    const target = new THREE.WebGLRenderTarget(1, 1, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, samples });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene3d, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.6, 0.9);
    // Blurring spreads one NaN pixel over the whole frame, i.e. a black screen.
    const highPass = this.bloom.materialHighPassFilter;
    highPass.fragmentShader = highPass.fragmentShader.replace(
      /(vec4 texel = texture2D\([^;]+;)/,
      "$1 if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.0);"
    );
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  // ─── World building ────────────────────────────────────────────────────

  private createLights() {
    const reach = this.scene.terrain.radius * 1.12;
    const { shadow } = this.keyLight;
    this.keyLight.castShadow = true;
    shadow.mapSize.set(2048, 2048);
    shadow.camera = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 40, 420);
    shadow.bias = -0.0006;
    shadow.normalBias = 0.35;
    this.scene3d.add(this.hemisphere, this.keyLight, this.keyLight.target);
  }

  private seededRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let value = Math.imul(state ^ (state >>> 15), 1 | state);
      value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  private createClouds() {
    const random = this.seededRandom(this.scene.terrain.seed + 9182);
    const radius = this.scene.terrain.radius;
    const puff = new THREE.IcosahedronGeometry(1, 2);
    for (let index = 0; index < 11; index += 1) {
      const group = new THREE.Group();
      const puffs = 4 + Math.floor(random() * 4);
      for (let p = 0; p < puffs; p += 1) {
        const along = (p / (puffs - 1) - 0.5) * 2;
        const size = (1 - Math.abs(along) * 0.55) * (5 + random() * 3);
        const mesh = new THREE.Mesh(puff, this.cloudMaterial);
        mesh.position.set(along * 13, size * 0.22, (random() - 0.5) * 5);
        mesh.scale.set(size * 1.25, size * 0.58, size * 0.95);
        group.add(mesh);
      }
      // Kept outside the island so none ever drifts through the camera.
      const angle = random() * Math.PI * 2;
      const distance = radius * (2.4 + random() * 2.2);
      group.position.set(Math.cos(angle) * distance, 62 + random() * 46, Math.sin(angle) * distance);
      group.scale.setScalar(1 + random() * 0.9);
      this.scene3d.add(group);
      this.clouds.push({ group, baseX: group.position.x, drift: 0.5 + random() * 1.2 });
    }
  }

  private createProps() {
    const random = this.seededRandom(this.scene.terrain.seed + 7331);
    const radius = this.scene.terrain.radius;
    const occupied = this.scene.soundObjects.map((object) => object.transform.position);
    const scatter = (count: number, spread: number, accept: (x: number, y: number, z: number) => boolean) => {
      const spots: Array<[number, number, number]> = [];
      for (let attempt = 0; attempt < count * 8 && spots.length < count; attempt += 1) {
        const r = Math.sqrt(random()) * radius * spread;
        const angle = random() * Math.PI * 2;
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y = surfaceY(x, z, this.scene);
        if (accept(x, y, z)) spots.push([x, y, z]);
      }
      return spots;
    };
    const instance = (position: [number, number, number], scale: number, color: string): InstanceSpec => ({
      transform: { position, rotation: [0, random() * 360, 0], scale: [scale, scale * (0.85 + random() * 0.4), scale] },
      tint: new THREE.Color(color)
    });
    const pick = (colors: string[]) => colors[Math.floor(random() * colors.length)];
    const clearOf = (x: number, z: number, distance: number) => occupied.every(([ox, , oz]) => Math.hypot(ox - x, oz - z) > distance);

    const summit = this.scene.terrain.heightScale * 1.7;
    // Trees are scenery, so they give way: none within reach of any camera rail.
    const lens = this.scene.paths.flatMap((path) => {
      const rail = this.railFor(path.id);
      if (!rail) return [];
      return Array.from({ length: Math.floor(rail.count / 4) }, (_, i) => [rail.data[i * 24], rail.data[i * 24 + 2]]);
    });
    const outOfShot = (x: number, z: number) => lens.every(([lx, lz]) => Math.hypot(lx - x, lz - z) > 4.5);
    // Groves, not a lattice: trees only where the noise field says "wood".
    const trees = scatter(130, 0.86, (x, y, z) => y > 1.9 && y < summit && softNoise(x * 1.9, z * 1.9) > -0.2 && clearOf(x, z, 2.8) && outOfShot(x, z));
    this.addField("tree", trees.map((p) => instance(p, 0.7 + random() * 0.85, pick(["#4f9b55", "#5da050", "#3f8a5c", "#79a848", "#d98f5a", "#e0a3a0"]))), { sway: 0.0022 });
    const rocks = scatter(60, 0.98, (x, y, z) => y > -0.3 && clearOf(x, z, 2.4));
    this.addField("rock", rocks.map((p) => instance(p, 0.4 + random() * 0.8, "#888888")));
    const flowers = scatter(420, 0.84, (x, y, z) => y > 1.5 && y < summit && softNoise(x * 3 - 9, z * 3 + 4) > -0.1);
    this.addField("flower", flowers.map((p) => instance(p, 0.4 + random() * 0.4, pick(["#ff8d7d", "#e89cff", "#ffd27a", "#ffffff", "#8fb7ff"]))), { sway: 0.05, castShadow: false });
    const grass = scatter(7000, 0.86, (_, y) => y > 1.35 && y < summit);
    this.addField(grassGeometry(), grass.map((p) => instance(p, 0.8 + random() * 0.9, pick(["#67a54b", "#86b852", "#4f9650"]))), { sway: 0.2, castShadow: false, doubleSided: true });

    const perches = scatter(260, 0.95, (_, y) => y > 0.6).map(([x, y, z]) => new THREE.Vector3(x, y + 1.2 + random() * 4, z));
    this.ambient = createAmbientFireflies(perches, this.time);
    this.scene3d.add(this.ambient.points);
  }

  private addField(model: ModelId | THREE.BufferGeometry, instances: InstanceSpec[], options: FieldOptions = {}) {
    if (instances.length === 0) return null;
    const geometry = typeof model === "string" ? modelGeometry(model) : model;
    const field = new InstancedField(geometry, instances, this.fieldUniforms, options);
    this.scene3d.add(field.mesh);
    return field;
  }

  private createSoundObjects() {
    const byModel = new Map<ModelId, Array<{ id: string; spec: InstanceSpec }>>();
    const enlist = (id: string, visual: SoundObjectVisual, transform: Transform, glow: THREE.Color) => {
      const [x, y, z] = transform.position;
      const rooted = GROUND_ROOTED_MODELS.has(visual.model);
      const spec = {
        transform: { ...transform, position: [x, rooted ? rootY(x, z, this.scene) : y, z] as Transform["position"] },
        tint: new THREE.Color(visual.color),
        glow
      };
      byModel.set(visual.model, [...(byModel.get(visual.model) ?? []), { id, spec }]);
      return spec;
    };

    const bases: THREE.Vector3[] = [];
    const colors: THREE.Color[] = [];
    for (const object of this.scene.soundObjects) {
      const color = glowColorFor(object);
      const spec = enlist(object.id, object.visual, object.transform, color);
      bases.push(new THREE.Vector3(...spec.transform.position));
      colors.push(color);
    }
    for (const object of this.scene.visualObjects) {
      enlist(object.id, object.visual, object.transform, new THREE.Color(object.visual.activeGlow ? object.visual.color : "#ffd98f"));
    }

    const homes = new Map<string, { field: InstancedField; slot: number }>();
    for (const [model, entries] of byModel) {
      const field = this.addField(model, entries.map((entry) => entry.spec));
      if (!field) continue;
      this.fields.push(field);
      entries.forEach((entry, slot) => homes.set(entry.id, { field, slot }));
    }
    this.scene.soundObjects.forEach((object, index) => {
      const home = homes.get(object.id);
      if (!home) return;
      this.singers.set(object.id, { ...home, color: colors[index], base: bases[index], top: 2.6 * object.transform.scale[1], flash: 0, awake: 0 });
    });
    // The temple keeps its lamp lit: a landmark once night falls.
    for (const object of this.scene.visualObjects) {
      const home = homes.get(object.id);
      home?.field.setState(home.slot, 0, 1);
    }
    this.beams = new BeamSystem(bases, colors);
  }

  private createAvatar() {
    const map = createGlowTexture();
    const sprite = (color: THREE.ColorRepresentation, size: number, opacity: number, depthTest = true) => {
      const result = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, color, opacity, depthTest, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
      );
      result.scale.setScalar(size);
      result.renderOrder = 5;
      return result;
    };
    // The halo shines through whatever stands in front, so the eye never loses it.
    this.avatarHalo = sprite(FIREFLY_COLOR, 8.5, 0.8, false);
    this.avatar.add(this.avatarHalo, sprite("#fffbe8", 3, 1), sprite("#fff3cf", 1.8, 0.7, false), this.avatarLight);
    this.scene3d.add(this.avatar);
  }

  private rebuildPath() {
    if (this.ribbon) {
      this.scene3d.remove(this.ribbon.mesh);
      this.ribbon.dispose();
    }
    const path = this.scene.paths.find((candidate) => candidate.id === this.selectedPathId) ?? this.scene.paths[0];
    this.ribbon = path ? new SongRibbon(path) : null;
    if (path) {
      const centre = path.points.reduce((sum, { p }) => [sum[0] + p[0], sum[1] + p[2]], [0, 0]);
      this.songBearing = Math.atan2(centre[0], centre[1]);
    }
    if (this.ribbon) this.scene3d.add(this.ribbon.mesh);
    this.createDebugPaths();
  }

  // ─── Debug overlays ────────────────────────────────────────────────────

  private createDebugPaths() {
    this.pathGroup.clear();
    for (const path of this.scene.paths) {
      const points = this.samplePathPoints(path, 400).map((point) => new THREE.Vector3(...point));
      const selected = path.id === this.selectedPathId;
      const material = new THREE.LineBasicMaterial({ color: selected ? "#fff1a8" : "#8fd8ff", transparent: true, opacity: selected ? 0.95 : 0.35 });
      this.pathGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
    }
    this.pathGroup.visible = this.debug;
  }

  private createDebugFields() {
    for (const object of this.scene.soundObjects) {
      const mesh = this.fieldMesh(object.field, object.visual.color);
      mesh.position.add(new THREE.Vector3(...object.transform.position));
      this.fieldGroup.add(mesh);
    }
  }

  private fieldMesh(field: SoundField, color: string): THREE.Object3D {
    const material = new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.24 });
    if (field.shape === "sphere") {
      return new THREE.Mesh(new THREE.SphereGeometry(field.params.radius, 16, 10), material);
    }
    if (field.shape === "ellipsoid") {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), material);
      mesh.scale.set(...field.params.radius);
      return mesh;
    }
    if (field.shape === "cone") {
      const radius = Math.tan(THREE.MathUtils.degToRad(field.params.angleDegrees / 2)) * field.params.range;
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, field.params.range, 24, 1, true), material);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.z = field.params.range / 2;
      return mesh;
    }
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(field.params.centerRadius, field.params.thickness, 8, 40), material);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  private samplePathPoints(path: Path3D, count: number) {
    return Array.from({ length: count }, (_, index) => samplePathAtTime(path, (path.duration * index) / Math.max(1, count - 1)));
  }
}
