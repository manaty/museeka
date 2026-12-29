import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { InstrumentId, IslandScene, Path3D, SoundField, SoundObject, SoundObjectVisual, Terrain, Transform, Vec3 } from "../core/types";
import { canSing, flightsOf, samplePathAtTime } from "../core/path";
import { FRONT_BEARING, SUN_BEARING } from "../core/view";
import { voicesOf } from "../core/voices";
import type { FreeFlyStart, RuntimeSnapshot } from "../runtime/MuseekaRuntime";
import { buildCameraRail, sampleCameraRail, type CameraRail } from "./cameraRail";
import { BeamSystem, createAmbientFireflies, createGlowTexture, ParticleSystem, RippleSystem } from "./effects";
import { Firefly, FIREFLY_COLOR } from "./firefly";
import { InstancedField, RISE_ONE, RISE_SPREAD, type FieldOptions, type FieldUniforms, type InstanceSpec } from "./InstancedField";
import { createGround, createSea, rockLine, rootY, SEA_LEVEL, softNoise, surfaceNormal, surfaceY, type Patch } from "./island";
import { grassGeometry, hasFineModel, modelGeometry, type ModelId } from "./models";
import { createMood, DAY_MOOD, duskMood, glowColorFor, lightOf, type Mood } from "./palette";
import { applyMoodToSky, createSkyDome, createSkyUniforms } from "./sky";

export type RendererOptions = {
  /** Cinematic: dusk-to-night light, bloom, adaptive quality. Off in the classic Studio. */
  cinematic?: boolean;
  reducedMotion?: boolean;
};

/** In "orbit" the visitor holds the camera: drag to turn, scroll to come closer. */
export type CameraShot = "intro" | "follow" | "finale" | "above" | "orbit";

type Singer = {
  singsFor?: InstrumentId;
  field: InstancedField;
  slot: number;
  delay: number;
  color: THREE.Color;
  base: THREE.Vector3;
  top: number;
  flash: number;
  awake: number;
};

type Orbit = { bearing: number; swing: number; radius: number; height: number; lookHeight: number; speed: number };

type Cloud = { group: THREE.Group; baseX: number; drift: number };

/** A place where a plant or a rock came up, and the lots it drew. */
type Sprout = { position: Vec3; turn: number; stretch: number; size: number; hue: number };

/** All stand on the ground, but for the birds. */
const isRooted = (model: ModelId) => model !== "bird";

/** Radius of the island every distance below was composed for. */
const USUAL_RADIUS = 96;
/** How long a new island takes to come out of the ground. */
export const RISE_SECONDS = RISE_SPREAD + RISE_ONE;
const FREE_FLY_MOOD = 0.6;
const IDLE_MOOD = 0.04;
/** Starts at `DESKTOP_QUALITY` or `TOUCH_QUALITY` and steps down if frames run long. */
const QUALITY = [
  { pixelRatio: 0.75, samples: 0, bloom: false, detail: 0.5 },
  { pixelRatio: 1, samples: 0, bloom: true, detail: 0.65 },
  { pixelRatio: 1, samples: 2, bloom: true, detail: 0.8 },
  { pixelRatio: 1.5, samples: 4, bloom: true, detail: 1 }
] as const;
const DESKTOP_QUALITY = 3;
const TOUCH_QUALITY = 2;
const STUDIO_PIXEL_RATIO = 2;

const RING_SIDES = 72;

/** A ring lying on the ground; it shows through whatever stands in front. */
function createRing(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1, 2, RING_SIDES),
    new THREE.MeshBasicMaterial({ color: "#ffe9a8", transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false })
  );
  ring.frustumCulled = false;
  ring.renderOrder = 6;
  ring.visible = false;
  return ring;
}

/** Frees the graphics memory an object and its children hold. */
function free(root: THREE.Object3D) {
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh || child instanceof THREE.Points || child instanceof THREE.Line)) return;
    child.geometry.dispose();
    for (const material of [child.material].flat()) material.dispose();
    if (child instanceof THREE.InstancedMesh) child.dispose();
    child.customDepthMaterial?.dispose();
  });
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Frame-rate independent smoothing factor. */
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class MuseekaRenderer {
  private readonly container: HTMLElement;
  private scene: IslandScene;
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
  private readonly rise = { value: RISE_SECONDS };
  private readonly fieldUniforms: FieldUniforms = { uTime: this.time, uGlowGain: { value: 1 }, uRise: { value: RISE_SECONDS } };
  private readonly ground = createGround();
  private readonly sea: ReturnType<typeof createSea>;
  private readonly hemisphere = new THREE.HemisphereLight();
  private readonly keyLight = new THREE.DirectionalLight();
  private readonly lightDirection = new THREE.Vector3();
  private readonly mood: Mood = createMood();
  private moodProgress = IDLE_MOOD;
  private shadowProgress = -1;
  /** Compass bearing of the current song on the island, and of the moon facing it. */
  private songBearing = 0;
  private finaleRadius = 142;
  private moonBearing = 0;

  /** Plants, rocks and fireflies; the stones live apart because they can be edited. */
  private readonly sceneryGroup = new THREE.Group();
  private scenery: Array<{ field: InstancedField; model: ModelId | "grass"; spots: Transform[] }> = [];
  private readonly stoneGroup = new THREE.Group();
  private singers = new Map<string, Singer>();
  private fields: Array<{ field: InstancedField; model: ModelId }> = [];
  private beams!: BeamSystem;
  private readonly ring = createRing();
  private selectedId: string | null = null;
  private readonly retired: THREE.Object3D[] = [];
  private readonly particles = new ParticleSystem(this.time);
  private readonly ripples = new RippleSystem(this.time);
  private ambient!: ReturnType<typeof createAmbientFireflies>;
  private readonly cloudMaterial = new THREE.MeshLambertMaterial({ flatShading: true, emissiveIntensity: 0.4 });
  private clouds: Cloud[] = [];

  /** The fireflies of the selected song, in the order of its flights. */
  private flock: Firefly[] = [];
  private flights: Path3D[] = [];
  private readonly flockGroup = new THREE.Group();
  /** One lamp for them all: every lamp costs time wherever it shines. */
  private readonly flockLight = new THREE.PointLight(FIREFLY_COLOR, 60, 30, 1.8);
  private readonly glow = createGlowTexture();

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
  private orbit: OrbitControls | null = null;
  private orbitFocus: THREE.Vector3 | null = null;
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
    this.sea = createSea({ ...this.sky, uTime: this.time }, this.ground);
    this.scene3d.add(createSkyDome(this.sky), this.sea.mesh, this.ground.mesh, this.sceneryGroup, this.stoneGroup);
    this.createClouds();
    this.flockGroup.add(this.flockLight);
    this.scene3d.add(this.flockGroup, this.hemisphere, this.keyLight, this.keyLight.target);
    this.scene3d.add(this.ripples.mesh, this.particles.points, this.pathGroup, this.fieldGroup, this.ring);
    this.setIsland(scene);
    this.setDebug(false);
    window.addEventListener("resize", this.resize);
  }

  // ─── Public API ────────────────────────────────────────────────────────

  /** Shows another island under the same sky, with the camera where it is. */
  setIsland(scene: IslandScene) {
    this.scene = scene;
    this.selectedPathId = scene.settings.defaultPathId;
    this.setLand(scene.terrain);
    this.setStones(scene.soundObjects);
    this.rebuildPath();
    this.restartSong();
    this.applyMood();
    this.resize();
  }

  /** Puts other land under the stones, with whatever grows on it. */
  setLand(terrain: Terrain) {
    this.scene = { ...this.scene, terrain };
    this.rails.clear();
    this.aimLights();
    this.ground.shape(terrain);
    this.retire(this.sceneryGroup);
    this.createScenery();
    this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * Moulds the land while someone is sculpting it, everywhere or only where the
   * brush passed. Plants ride the ground; `setLand` then lets them settle.
   */
  mouldLand(terrain: Terrain, patch?: Patch) {
    this.scene = { ...this.scene, terrain };
    this.ground.shape(terrain, patch);
    for (const { field, spots } of this.scenery) {
      spots.forEach((spot, index) => {
        const [x, , z] = spot.position;
        if (patch && Math.hypot(x - patch.x, z - patch.z) > patch.reach) return;
        spot.position = [x, surfaceY(x, z, this.scene), z];
        field.place(index, spot);
      });
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Swaps the stones, keeping the land, the flights and which ones are awake. */
  setStones(soundObjects: SoundObject[]) {
    this.scene = { ...this.scene, soundObjects };
    const before = this.singers;
    this.retire(this.stoneGroup);
    this.singers = new Map();
    this.fields = [];
    this.createSoundObjects();
    for (const [id, singer] of this.singers) singer.awake = before.get(id)?.awake ?? 0;
    this.createDebugFields();
    this.dressFlock();
    this.select(this.singers.has(this.selectedId ?? "") ? this.selectedId : null);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Swaps the flights for edited ones, in the middle of a song if need be. */
  setFlights(paths: Path3D[]) {
    this.scene = { ...this.scene, paths };
    this.rails.clear();
    this.rebuildPath();
  }

  /** Slides one stone somewhere else, as it is dragged. */
  moveStone(id: string, position: Vec3) {
    const index = this.scene.soundObjects.findIndex((object) => object.id === id);
    const singer = this.singers.get(id);
    if (index < 0 || !singer) return;
    const object = this.scene.soundObjects[index];
    const transform = this.standing({ ...object.transform, position }, object.visual);
    singer.base.set(...transform.position);
    singer.field.place(singer.slot, transform);
    this.beams.place(index, singer.base);
    this.select(id);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Brings the stones out of the ground in the order their songs need them. */
  raiseStones() {
    if (!this.reducedMotion) this.rise.value = 0;
  }

  /** Rings one stone, or none. */
  select(id: string | null) {
    const singer = id ? this.singers.get(id) : undefined;
    this.selectedId = singer ? id : null;
    this.circle(singer ? (singer.base.toArray() as Vec3) : null);
  }

  /** Draws a ring on the ground around a place, or takes it away. */
  circle(place: Vec3 | null, radius = 2) {
    this.ring.visible = place !== null;
    if (!place) return;
    const [x, , z] = place;
    const half = 0.12 + radius * 0.008;
    const points = this.ring.geometry.getAttribute("position");
    for (let index = 0; index < points.count; index += 1) {
      const angle = ((index % (RING_SIDES + 1)) / RING_SIDES) * Math.PI * 2;
      const reach = radius + (index > RING_SIDES ? half : -half);
      const [dx, dz] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
      points.setXYZ(index, dx, Math.max(SEA_LEVEL, surfaceY(x + dx, z + dz, this.scene)) + 0.3, dz);
    }
    points.needsUpdate = true;
    this.ring.position.set(x, 0, z);
    this.ring.scale.setScalar(1);
  }

  /** The stone under a point of the screen, if any. */
  pick(ndcX: number, ndcY: number): string | null {
    const ray = this.rayThrough(ndcX, ndcY);
    const horizon = (this.groundAlong(ray) ?? Infinity) + 3;
    const body = new THREE.Vector3();
    let nearest: string | null = null;
    let nearestAt = horizon;
    for (const [id, { base, top }] of this.singers) {
      body.copy(base).setY(base.y + top * 0.5);
      const along = body.clone().sub(ray.origin).dot(ray.direction);
      // Far stones are small on screen, so they get a little more room.
      if (along > 0 && along < nearestAt && ray.distanceToPoint(body) < 1.3 + along * 0.006) {
        nearest = id;
        nearestAt = along;
      }
    }
    return nearest;
  }

  /** Glides the visitor's camera over to a place on the island. */
  lookAt(place: Vec3) {
    this.orbitFocus = new THREE.Vector3(...place);
  }

  setSelectedPath(pathId: string) {
    this.selectedPathId = pathId;
    this.rebuildPath();
    this.restartSong();
  }

  /** Puts every stone back to sleep and lifts the pen off the ribbons. */
  restartSong() {
    for (const singer of this.singers.values()) {
      singer.flash = 0;
      singer.awake = 0;
    }
    this.lastPathTime = 0;
    for (const firefly of this.flock) firefly.restart();
  }

  setDebug(debug: boolean) {
    this.debug = debug;
    this.pathGroup.visible = debug;
    this.fieldGroup.visible = debug;
  }

  setShot(shot: CameraShot) {
    this.shot = shot;
    if (shot === "orbit") this.grabCamera();
    else if (this.orbit) this.orbit.enabled = false;
  }

  /** Frees the main button and a single finger for something else than turning the camera. */
  holdCamera(still: boolean) {
    if (!this.orbit) return;
    this.orbit.mouseButtons.LEFT = still ? null : THREE.MOUSE.ROTATE;
    this.orbit.touches.ONE = still ? null : THREE.TOUCH.ROTATE;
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

    this.updateRise(dt);
    if (this.selectedId) {
      const beat = 1 + Math.sin(this.time.value * 3.2) * 0.05;
      this.ring.scale.set(beat, 1, beat);
    }
    this.adaptQuality(elapsed);
    this.updateMood(snapshot, dt);
    this.updateClouds(dt);
    this.updateFlock(snapshot, dt);
    this.updateSingers(snapshot, dt);
    this.updateCamera(snapshot, dt);
    this.updateDetail(dt);

    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene3d, this.camera);
    this.particles.afterRender();
    for (const object of this.retired.splice(0)) free(object);
  }

  /** Where a point of the screen touches the land or the sea, if it does. */
  raycastToTerrain(ndcX: number, ndcY: number): Vec3 | null {
    const ray = this.rayThrough(ndcX, ndcY);
    const distance = this.groundAlong(ray);
    return distance === null ? null : (ray.at(distance, new THREE.Vector3()).toArray() as Vec3);
  }

  private rayThrough(ndcX: number, ndcY: number): THREE.Ray {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    return raycaster.ray;
  }

  /** Walks a ray until it goes under the ground or the waves, in strides as long as it is high. */
  private groundAlong({ origin, direction }: THREE.Ray): number | null {
    const heightAt = (t: number) => {
      const x = origin.x + direction.x * t;
      const z = origin.z + direction.z * t;
      return origin.y + direction.y * t - Math.max(SEA_LEVEL, surfaceY(x, z, this.scene));
    };
    let above = 0;
    let height = heightAt(0);
    while (height > 0 && above < 1200) {
      const next = above + Math.max(0.4, height * 0.5);
      height = heightAt(next);
      if (height > 0) {
        above = next;
        continue;
      }
      let under = next;
      for (let step = 0; step < 12; step += 1) {
        const middle = (above + under) / 2;
        if (heightAt(middle) > 0) above = middle;
        else under = middle;
      }
      return under;
    }
    return null;
  }

  dispose() {
    window.removeEventListener("resize", this.resize);
    for (const object of [this.scene3d, ...this.retired]) free(object);
    this.composer?.dispose();
    this.orbit?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // browsers only allow a handful at once
    this.container.replaceChildren();
  }

  // ─── Frame ─────────────────────────────────────────────────────────────

  private updateMood(snapshot: RuntimeSnapshot, dt: number) {
    if (!this.cinematic) return;
    let target = IDLE_MOOD;
    if (this.shot !== "intro") {
      if (snapshot.mode === "freefly") target = Math.max(FREE_FLY_MOOD, Math.min(this.moodProgress, 0.85));
      else if (this.shot === "orbit" && !snapshot.playing) target = IDLE_MOOD; // daylight to work by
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
    this.sea.uniforms.uDeep.value.copy(mood.seaDeep);
    this.sea.uniforms.uShallow.value.copy(mood.seaShallow);
    this.cloudMaterial.color.copy(mood.cloud);
    this.cloudMaterial.emissive.copy(mood.cloud);
    this.fieldUniforms.uGlowGain.value = mood.glow;
    this.beams.uniforms.uGlowGain.value = mood.glow;
    this.ambient.uniforms.uNight.value = THREE.MathUtils.smoothstep(mood.stars, 0.05, 0.7);
    this.flockLight.intensity = mood.glow * 24;
    if (Math.abs(this.moodProgress - this.shadowProgress) > 0.004) {
      this.shadowProgress = this.moodProgress;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** Each stone shows its colour for a moment as it breaks the surface. */
  private updateRise(dt: number) {
    const before = this.rise.value;
    if (before >= RISE_SECONDS) return;
    this.rise.value += dt;
    this.renderer.shadowMap.needsUpdate = true;
    for (const singer of this.singers.values()) {
      const surfacing = singer.delay + RISE_ONE * 0.4;
      if (before < surfacing && this.rise.value >= surfacing) this.burst(singer, 8);
    }
  }

  private updateClouds(dt: number) {
    const wrapDistance = this.scene.terrain.radius * 3;
    for (const cloud of this.clouds) {
      cloud.group.position.x += cloud.drift * dt;
      if (cloud.group.position.x > cloud.baseX + wrapDistance) cloud.group.position.x = cloud.baseX - wrapDistance;
    }
  }

  private updateFlock(snapshot: RuntimeSnapshot, dt: number) {
    const visible = this.flock.length === snapshot.companions.length + 1 && snapshot.mode === "path" && (this.shot === "follow" || (this.shot === "orbit" && snapshot.time > 0));
    this.flockGroup.visible = visible;
    if (!visible) {
      for (const firefly of this.flock) firefly.vanish();
      return;
    }
    if (snapshot.time < this.lastPathTime - 0.05) this.restartSong();
    this.lastPathTime = snapshot.time;
    const places = [snapshot.player, ...snapshot.companions];
    this.flockLight.position.setScalar(0);
    this.flockLight.color.setScalar(0);
    this.flock.forEach((firefly, index) => {
      firefly.fly(places[index], this.time.value, dt, this.particles);
      this.flockLight.position.addScaledVector(firefly.figure.position, 1 / this.flock.length);
      this.flockLight.color.add(firefly.color);
    });
    this.flockLight.color.multiplyScalar(1 / this.flock.length).lerp(FIREFLY_COLOR, 0.5);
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
    for (const { field } of this.fields) field.commitState();
    this.beams.commitState();

    this.reveal += ((this.shot === "finale" ? 1 : 0) - this.reveal) * damp(0.9, dt);
    this.beams.uniforms.uReveal.value = this.reveal;
    for (const { ribbon } of this.flock) ribbon.uniforms.uReveal.value = this.reveal;
  }

  /** Draws what is near the camera from fine models, which are made one a frame at most. */
  private updateDetail(dt: number) {
    const drawn = [...this.fields, ...this.scenery];
    for (const { field, model } of drawn) {
      if (model === "grass" || field.refined) continue;
      const ready = hasFineModel(model);
      field.refine(modelGeometry(model, true));
      if (!ready) break;
    }
    this.camera.updateMatrixWorld();
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const { field } of drawn) field.lookFrom(this.camera.position, view, QUALITY[this.quality].detail, dt);
  }

  private sing(singer: Singer) {
    singer.awake = 1;
    this.flock[this.flights.findIndex((flight) => canSing(flight, singer))]?.sing(singer.color);
    this.burst(singer, Math.round(22 * this.room));
  }

  /** The room each firefly takes in the picture: the more there are, the less. */
  private get room(): number {
    return Math.max(0.55, Math.max(1, this.flights.length) ** -0.35);
  }

  /** A flash, a ripple on the ground and sparks, all in the stone's own colour. */
  private burst(singer: Singer, sparks: number) {
    singer.flash = this.room;
    const at = this.time.value;
    this.ripples.emit(
      new THREE.Vector3(singer.base.x, Math.max(singer.base.y, SEA_LEVEL) + 0.22, singer.base.z),
      singer.base.y < SEA_LEVEL ? new THREE.Vector3(0, 1, 0) : surfaceNormal(singer.base.x, singer.base.z, this.scene),
      singer.color,
      this.room,
      at
    );
    const origin = new THREE.Vector3();
    const velocity = new THREE.Vector3();
    for (let index = 0; index < sparks; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spread = 1.5 + Math.random() * 4.5;
      origin.set(singer.base.x, singer.base.y + singer.top * (0.5 + Math.random() * 0.5), singer.base.z);
      velocity.set(Math.cos(angle) * spread, 2.5 + Math.random() * 7, Math.sin(angle) * spread);
      this.particles.emit(origin, velocity, singer.color, 1.5, 1 + Math.random() * 1.3, 0.3 + Math.random() * 0.45, at);
    }
  }

  // ─── Camera ────────────────────────────────────────────────────────────

  private updateCamera(snapshot: RuntimeSnapshot, dt: number) {
    if (this.shot === "orbit") {
      this.updateOrbit(dt);
      return;
    }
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
    else if (this.shot === "intro") this.aimOrbit({ bearing: FRONT_BEARING, swing: 0.2, radius: 160, height: 26, lookHeight: 19, speed: 0.06 });
    else if (this.shot === "above") this.aimAbove();
    else if (this.shot === "finale") this.aimOrbit({ bearing: this.songBearing - 0.3, swing: 0.45, radius: this.finaleRadius, height: 12 + this.finaleRadius * 0.21, lookHeight: 12, speed: 0.045 });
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

  /** Hands the camera over from wherever it is, ready for a press already under way. */
  private grabCamera() {
    this.orbit ??= new OrbitControls(this.camera, this.renderer.domElement);
    if (this.shotKey === "orbit") return;
    this.shotKey = "orbit";
    this.orbitFocus = null;
    Object.assign(this.orbit, {
      enabled: true,
      enableDamping: !this.reducedMotion,
      rotateSpeed: 0.7,
      screenSpacePanning: false, // slide over the island, not up into the sky
      maxPolarAngle: Math.PI * 0.49,
      minDistance: 6,
      maxDistance: 260 * this.size
    });
    this.orbit.target.copy(this.pose.target);
  }

  private updateOrbit(dt: number) {
    const { orbit } = this;
    if (!orbit) return;
    if (this.orbitFocus) {
      const step = this.orbitFocus.clone().sub(orbit.target);
      if (step.length() < 0.1) this.orbitFocus = null;
      step.multiplyScalar(this.reducedMotion ? 1 : damp(5, dt));
      orbit.target.add(step);
      this.camera.position.add(step);
      const reach = this.camera.position.distanceTo(orbit.target);
      if (reach > 34) this.camera.position.lerp(orbit.target, damp(2.5, dt) * (1 - 34 / reach));
    }
    orbit.target.clampLength(0, this.scene.terrain.radius);
    orbit.update(dt);
    const floor = Math.max(SEA_LEVEL, surfaceY(this.camera.position.x, this.camera.position.z, this.scene)) + 1.5;
    if (this.camera.position.y < floor) {
      this.camera.position.y = floor;
      this.camera.lookAt(orbit.target);
    }
    this.pose.position.copy(this.camera.position);
    this.pose.target.copy(orbit.target);
  }

  /** How big this island is next to the usual one. */
  private get size(): number {
    return this.scene.terrain.radius / USUAL_RADIUS;
  }

  /** Slow swing around a bearing, with the sun or moon on the far side. */
  private aimOrbit({ bearing, swing, radius, height, lookHeight, speed }: Orbit) {
    const angle = bearing + (this.reducedMotion ? 0 : Math.sin((this.time.value - this.shotStartedAt) * speed) * swing);
    // Portrait screens are narrow: step back, but not so far the haze wins.
    const fit = radius * this.size * THREE.MathUtils.clamp(1.1 / this.camera.aspect, 1, 1.6);
    this.goal.position.set(Math.sin(angle) * fit, height * (fit / radius), Math.cos(angle) * fit);
    this.goal.target.set(0, lookHeight * this.size, 0);
  }

  /** The whole island like a map, its front at the bottom of the screen. */
  private aimAbove() {
    const { fov, aspect } = this.camera;
    const height = (this.scene.terrain.radius * 1.2) / (Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.min(1, aspect));
    this.goal.position.set(Math.sin(FRONT_BEARING), 12, Math.cos(FRONT_BEARING)).multiplyScalar(height / 12);
    this.goal.target.set(0, 0, 0);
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
    return { position: [x, y, z], yaw: Math.atan2(target.x - position.x, -(target.z - position.z)), pitch: -0.12 };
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
    // Lean gently towards the fireflies themselves when they dart off the rail's focus.
    const places = [snapshot.player, ...snapshot.companions].map(({ position }) => new THREE.Vector3(...position));
    const middle = places.reduce((sum, place) => sum.addScaledVector(place, 1 / places.length), new THREE.Vector3());
    this.followOffset.lerp(middle.sub(new THREE.Vector3(fx, fy, fz)).multiplyScalar(0.35), damp(2.2, dt));
    this.goal.target.set(fx, fy + 0.8, fz).add(this.followOffset);
  }

  private get selectedPath(): Path3D | undefined {
    return this.scene.paths.find((candidate) => candidate.id === this.selectedPathId) ?? this.scene.paths[0];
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

  /** Fits shadows and haze to the island's size. */
  private aimLights() {
    const reach = this.scene.terrain.radius * 1.12;
    const { shadow } = this.keyLight;
    this.keyLight.castShadow = true;
    shadow.mapSize.set(2048, 2048);
    shadow.camera = new THREE.OrthographicCamera(-reach, reach, reach, -reach, 40, 420);
    shadow.bias = -0.0006;
    shadow.normalBias = 0.35;
    this.fog.near = 130 * Math.max(1, this.size);
    this.fog.far = 620 * Math.max(1, this.size);
  }

  /**
   * Empties a group, but frees its contents only after the next frame: what
   * replaces them can then use the same compiled shaders instead of waiting.
   */
  private retire(group: THREE.Group) {
    this.retired.push(...group.children);
    group.clear();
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

  private createScenery() {
    this.scenery = [];
    const { radius, seed } = this.scene.terrain;
    const share = Math.min(1.6, this.size ** 2);
    const occupied = this.scene.soundObjects.map((object) => object.transform.position);
    // Every try draws the same lots whatever becomes of it, so that reshaping
    // one hill leaves the plants everywhere else as they were.
    const scatter = (kind: number, usual: number, spread: number, accept: (x: number, y: number, z: number, size: number) => boolean) => {
      const random = this.seededRandom(seed + 7331 * kind);
      const sprouts: Sprout[] = [];
      const count = Math.round(usual * share);
      for (let attempt = 0; attempt < count * 8 && sprouts.length < count; attempt += 1) {
        const r = Math.sqrt(random()) * radius * spread;
        const angle = random() * Math.PI * 2;
        const lots = { turn: random(), stretch: random(), size: random(), hue: random() };
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y = surfaceY(x, z, this.scene);
        if (accept(x, y, z, lots.size)) sprouts.push({ position: [x, y, z], ...lots });
      }
      return sprouts;
    };
    const scaleOf = (size: number, [smallest, largest]: [number, number]) => smallest + size * (largest - smallest);
    const grow = (model: ModelId | "grass", sprouts: Sprout[], sizes: [number, number], colors: string[], options?: FieldOptions) => {
      if (sprouts.length === 0) return;
      const spots = sprouts.map(({ position, turn, stretch, size }): Transform => {
        const scale = scaleOf(size, sizes);
        return { position, rotation: [0, turn * 360, 0], scale: [scale, scale * (0.85 + stretch * 0.4), scale] };
      });
      const instances = spots.map((transform, index) => ({ transform, tint: new THREE.Color(colors[Math.floor(sprouts[index].hue * colors.length)]) }));
      const field = new InstancedField(model === "grass" ? grassGeometry() : modelGeometry(model), instances, this.fieldUniforms, options);
      this.scenery.push({ field, model, spots });
      this.sceneryGroup.add(field.mesh);
    };
    const clearOf = (x: number, z: number, distance: number) => occupied.every(([ox, , oz]) => Math.hypot(ox - x, oz - z) > distance);

    const summit = rockLine(this.scene.terrain) * 0.97;
    // Trees are scenery, so they give way to every flight, to every camera and to what it looks at.
    const flights = this.scene.paths.flatMap(flightsOf).flatMap((flight) => this.samplePathPoints(flight, Math.ceil(flight.duration * 8)));
    const views = this.scene.paths.flatMap((path) => {
      const rail = this.railFor(path.id);
      const eye = (index: number) => new THREE.Vector3().fromArray(rail!.data, index);
      return rail ? Array.from({ length: Math.floor(rail.count / 4) }, (_, i) => new THREE.Line3(eye(i * 24), eye(i * 24 + 3))) : [];
    });
    const crown = new THREE.Vector3();
    const inView = new THREE.Vector3();
    const outOfTheWay = (x: number, y: number, z: number, scale: number) => {
      crown.set(x, y + 3 * scale, z);
      return (
        flights.every(([fx, , fz]) => Math.hypot(fx - x, fz - z) > 2.6) &&
        views.every((view) => Math.hypot(view.start.x - x, view.start.z - z) > 4.5 && view.closestPointToPoint(crown, true, inView).distanceTo(crown) > 1.9 * scale)
      );
    };
    const treeSizes: [number, number] = [0.7, 1.55];
    // Groves, not a lattice: trees only where the noise field says "wood".
    const trees = scatter(1, 130, 0.86, (x, y, z, size) => y > 1.9 && y < summit && softNoise(x * 1.9, z * 1.9) > -0.2 && clearOf(x, z, 2.8) && outOfTheWay(x, y, z, scaleOf(size, treeSizes)));
    const rocks = scatter(2, 60, 0.98, (x, y, z) => y > -0.3 && clearOf(x, z, 2.4));
    const flowers = scatter(3, 420, 0.84, (x, y, z) => y > 1.5 && y < summit && softNoise(x * 3 - 9, z * 3 + 4) > -0.1);
    const grass = scatter(4, 7000, 0.86, (_, y) => y > 1.35 && y < summit);
    grow("tree", trees, treeSizes, ["#4f9b55", "#5da050", "#3f8a5c", "#79a848", "#d98f5a", "#e0a3a0"], { sway: 0.0022 });
    grow("rock", rocks, [0.4, 1.2], ["#888888"]);
    grow("flower", flowers, [0.4, 0.8], ["#ff8d7d", "#e89cff", "#ffd27a", "#ffffff", "#8fb7ff"], { sway: 0.05, castShadow: false });
    grow("grass", grass, [0.8, 1.7], ["#67a54b", "#86b852", "#4f9650"], { sway: 0.2, castShadow: false, doubleSided: true });

    const perches = scatter(5, 260, 0.95, (_, y) => y > 0.6).map(({ position: [x, y, z], stretch }) => new THREE.Vector3(x, y + 1.2 + stretch * 4, z));
    const night = this.ambient?.uniforms.uNight.value ?? 0;
    this.ambient = createAmbientFireflies(perches, this.time);
    this.ambient.uniforms.uNight.value = night;
    this.ambient.uniforms.uScale.value = this.renderer.domElement.height;
    this.sceneryGroup.add(this.ambient.points);
  }

  /** Where a model really stands: rooted ones follow the drawn ground. */
  private standing(transform: Transform, { model }: SoundObjectVisual): Transform {
    const [x, y, z] = transform.position;
    return { ...transform, position: [x, isRooted(model) ? rootY(x, z, this.scene) : y, z] };
  }

  private createSoundObjects() {
    const byModel = new Map<ModelId, Array<{ id: string; spec: InstanceSpec }>>();
    const delayOf = (index: number) => (RISE_SPREAD * index) / Math.max(1, this.scene.soundObjects.length - 1);
    const enlist = (id: string, visual: SoundObjectVisual, transform: Transform, glow: THREE.Color, delay = 0) => {
      const spec = { transform: this.standing(transform, visual), tint: new THREE.Color(visual.color), glow, delay };
      byModel.set(visual.model, [...(byModel.get(visual.model) ?? []), { id, spec }]);
      return spec;
    };

    const bases: THREE.Vector3[] = [];
    const colors: THREE.Color[] = [];
    this.scene.soundObjects.forEach((object, index) => {
      const color = glowColorFor(object);
      const spec = enlist(object.id, object.visual, object.transform, color, delayOf(index));
      bases.push(new THREE.Vector3(...spec.transform.position));
      colors.push(color);
    });
    for (const object of this.scene.visualObjects) {
      enlist(object.id, object.visual, object.transform, new THREE.Color(object.visual.activeGlow ? object.visual.color : "#ffd98f"));
    }

    const homes = new Map<string, { field: InstancedField; slot: number }>();
    for (const [model, entries] of byModel) {
      const field = new InstancedField(modelGeometry(model), entries.map((entry) => entry.spec), { ...this.fieldUniforms, uRise: this.rise });
      this.stoneGroup.add(field.mesh);
      this.fields.push({ field, model });
      entries.forEach((entry, slot) => homes.set(entry.id, { field, slot }));
    }
    this.scene.soundObjects.forEach((object, index) => {
      const home = homes.get(object.id);
      if (!home) return;
      this.singers.set(object.id, { ...home, singsFor: object.singsFor, delay: delayOf(index), color: colors[index], base: bases[index], top: 2.6 * object.transform.scale[1], flash: 0, awake: 0 });
    });
    // The temple keeps its lamp lit: a landmark once night falls.
    for (const object of this.scene.visualObjects) {
      const home = homes.get(object.id);
      home?.field.setState(home.slot, 0, 1);
    }
    const gain = this.beams?.uniforms.uGlowGain.value ?? 1;
    this.beams = new BeamSystem(bases, colors);
    this.beams.uniforms.uGlowGain.value = gain;
    this.stoneGroup.add(this.beams.mesh);
  }

  /** Calls the fireflies of the selected song, each with the ribbon it draws. */
  private rebuildPath() {
    const before = this.flights.map(({ instrument }, index) => ({ instrument, firefly: this.flock[index] }));
    const path = this.selectedPath;
    this.flights = path ? flightsOf(path) : [];
    this.flock = this.flights.map((flight, index) => new Firefly(flight, { glow: this.glow, among: flight.instrument !== undefined, size: this.room, phase: index * 2.4 }));
    this.dressFlock();
    for (const { instrument, firefly } of before) {
      this.flock[this.flights.findIndex((flight) => flight.instrument === instrument)]?.ribbon.repaintFrom(firefly.ribbon);
      this.flockGroup.remove(firefly.figure);
      this.scene3d.remove(firefly.ribbon.mesh);
      firefly.dispose();
    }
    for (const { figure, ribbon } of this.flock) {
      this.flockGroup.add(figure);
      this.scene3d.add(ribbon.mesh);
    }
    if (this.flights.length > 0) {
      const places = this.flights.flatMap(({ points }) => points.map(({ p }) => p));
      const [sumX, sumZ] = places.reduce((sum, [x, , z]) => [sum[0] + x, sum[1] + z], [0, 0]);
      this.songBearing = Math.atan2(sumX, sumZ);
      // Small drawings are seen from closer, without losing the island around them.
      const [sin, cos] = [Math.sin(this.songBearing), Math.cos(this.songBearing)];
      const halfWidth = places.reduce((widest, [x, , z]) => Math.max(widest, Math.abs(x * cos - z * sin)), 0);
      this.finaleRadius = THREE.MathUtils.clamp((Math.hypot(sumX, sumZ) / places.length + halfWidth * 1.9) / this.size, 124, 142);
    }
    this.createDebugPaths();
  }

  /** Gives each firefly that has its own objects their colour. */
  private dressFlock() {
    const path = this.selectedPath;
    for (const { instrument, color } of path ? voicesOf(path, this.scene.soundObjects) : []) {
      this.flock[this.flights.findIndex((flight) => flight.instrument === instrument)]?.wear(lightOf(color));
    }
  }

  // ─── Debug overlays ────────────────────────────────────────────────────

  private createDebugPaths() {
    this.retire(this.pathGroup);
    for (const flight of this.scene.paths.flatMap(flightsOf)) {
      const points = this.samplePathPoints(flight, 400).map((point) => new THREE.Vector3(...point));
      const selected = flight.id === this.selectedPathId;
      const material = new THREE.LineBasicMaterial({ color: selected ? "#fff1a8" : "#8fd8ff", transparent: true, opacity: selected ? 0.95 : 0.35 });
      this.pathGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material));
    }
    this.pathGroup.visible = this.debug;
  }

  private createDebugFields() {
    this.retire(this.fieldGroup);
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
