import type { Encounter, InstrumentId, IslandScene, Path3D, PlayerState, SoundObject, Vec3 } from "../core/types";
import { computeEncounters, ENCOUNTER_STEP } from "../core/encounter";
import { fieldReach } from "../core/fields";
import { aboveGround, samplePathState } from "../core/path";
import { terrainGroundY } from "../core/terrain";
import { AudioEngine, type NoteEvent, type SampleLoadProgress } from "../audio/AudioEngine";
import { PlaybackController } from "./PlaybackController";
import { FreeFlyController, type FreeFlyInput } from "./FreeFlyController";

// Longer stalls (tab switch, sleep) pause the piece instead of fast-forwarding.
const MAX_CATCH_UP = 0.25;

/** Flying by hand, the lowest one can go is just above the heart of a stone. */
const FREE_FLY_CLEARANCE = 2.2;

export type FreeFlyStart = { position: Vec3; yaw: number; pitch: number };

export type RuntimeMode = "path" | "freefly";

export type RuntimeSnapshot = {
  time: number;
  duration: number;
  playing: boolean;
  mode: RuntimeMode;
  player: ReturnType<PlaybackController["getState"]>;
  activeObjects: string[];
  recentTriggers: string[];
  encounters: Encounter[];
  /** Notes that sounded during this update, with the objects that sang them. */
  notes: NoteEvent[];
  freeFlyYaw?: number;
  freeFlyPitch?: number;
};

export type RuntimeOptions = {
  /** Only load the instruments this scene plays, instead of the full library. */
  onlySceneInstruments?: boolean;
};

function instrumentsIn(scene: IslandScene): InstrumentId[] {
  return [
    ...new Set(
      scene.soundObjects.flatMap(({ audio }) => [
        audio.instrument,
        ...(audio.generator === "phrase" ? audio.notes.flatMap((note) => note.instrument ?? []) : [])
      ])
    )
  ];
}

export class MuseekaRuntime {
  readonly audio: AudioEngine;
  readonly freeFly = new FreeFlyController();
  private scene: IslandScene;
  private playback: PlaybackController;
  private mode: RuntimeMode = "path";
  private freeFlyInput: FreeFlyInput | null = null;
  private accumulatedTime = 0;
  private activeObjects: string[] = [];
  private encounters: Encounter[] = [];
  private recentTriggers: string[] = [];
  private previousActive = new Set<string>();
  private withinReach = new Set<SoundObject>();
  /** Next point of the listening grid the firefly has yet to reach. */
  private nextTick = 0;

  constructor(scene: IslandScene, options: RuntimeOptions = {}) {
    this.scene = scene;
    this.audio = new AudioEngine(options.onlySceneInstruments ? { instruments: instrumentsIn(scene) } : {});
    this.playback = new PlaybackController(this.currentPath());
    this.audio.setMasterVolume(scene.settings.audio.masterVolume);
  }

  getMode(): RuntimeMode {
    return this.mode;
  }

  /** `start` opens free flight from a given viewpoint instead of the firefly's. */
  setMode(mode: RuntimeMode, start?: FreeFlyStart) {
    if (mode === this.mode) return;
    this.mode = mode;
    // Free-fly = user steering manually; loosen the peak guard so a near-
    // miss still fires the note (parcours mode keeps the strict guard so
    // overshoot brushes don't add extras).
    this.audio.setPermissivePeakGuard(mode === "freefly");
    if (mode === "freefly") {
      const { position } = this.playback.getState();
      if (start) this.freeFly.initialize(start.position, start.yaw, start.pitch);
      else this.freeFly.initialize(position);
    }
    this.audio.reset();
    this.previousActive.clear();
    this.recentTriggers = [];
  }

  setFreeFlyInput(input: FreeFlyInput) {
    this.freeFlyInput = input;
  }

  currentPath(): Path3D {
    return this.scene.paths.find((path) => path.id === this.scene.settings.defaultPathId) ?? this.scene.paths[0];
  }

  setPath(pathId: string) {
    const path = this.scene.paths.find((candidate) => candidate.id === pathId);
    if (!path) return;
    this.scene = { ...this.scene, settings: { ...this.scene.settings, defaultPathId: pathId } };
    this.playback.setPath(path);
    this.settle();
  }

  setPlaying(playing: boolean) {
    this.playback.setPlaying(playing);
  }

  setSpeed(speed: number) {
    this.playback.setSpeed(speed);
  }

  /** Jumps within the piece. Nothing between the two moments is played. */
  seek(time: number) {
    this.playback.seek(time);
    this.settle();
  }

  restart() {
    this.playback.restart();
    this.settle();
  }

  /** After a jump: forget what was ringing, listen from the new moment on. */
  private settle() {
    this.audio.reset();
    this.previousActive.clear();
    this.nextTick = Math.ceil(this.playback.getTime() / ENCOUNTER_STEP - 1e-6);
  }

  setMasterVolume(volume: number) {
    this.audio.setMasterVolume(volume);
  }

  async unlockAudio() {
    await this.audio.start();
  }

  /** Loads an instrument the island did not use until now. */
  prepareInstrument(instrument: InstrumentId): Promise<void> {
    return this.audio.prepareInstrument(instrument);
  }

  prepareAudioSamples(onProgress?: (progress: SampleLoadProgress) => void): Promise<void> {
    return this.audio.prepareSamples(onProgress);
  }

  update(dt: number): RuntimeSnapshot {
    const elapsed = Math.min(MAX_CATCH_UP, Math.max(0, dt));
    const player = aboveGround(this.mode === "freefly" ? this.advanceFreeFly(elapsed) : this.advancePath(elapsed), this.scene.terrain);
    const freefly = this.mode === "freefly";

    return {
      time: freefly ? this.accumulatedTime : this.playback.getTime(),
      duration: freefly ? 0 : this.currentPath().duration,
      playing: freefly || this.playback.isPlaying(),
      mode: this.mode,
      player,
      activeObjects: this.activeObjects,
      recentTriggers: this.recentTriggers,
      encounters: this.encounters,
      notes: this.audio.takeNotes(),
      freeFlyYaw: freefly ? this.freeFly.getYaw() : undefined,
      freeFlyPitch: freefly ? this.freeFly.getPitch() : undefined
    };
  }

  /** Moves along the path, listening at every grid point crossed on the way. */
  private advancePath(dt: number): PlayerState {
    const path = this.currentPath();
    const before = this.playback.getTime();
    const player = this.playback.update(dt);
    const after = this.playback.getTime();
    if (after === before) return player;
    const secondsPerPathSecond = dt / (after - before);
    for (; this.nextTick * ENCOUNTER_STEP <= after + 1e-6; this.nextTick += 1) {
      const time = this.nextTick * ENCOUNTER_STEP;
      const state = samplePathState(path, time, time - ENCOUNTER_STEP);
      this.listen(aboveGround(state, this.scene.terrain), time, (after - time) * secondsPerPathSecond);
    }
    return player;
  }

  /** Free flight has no score to match: just never skip over a field, and glide over the hills. */
  private advanceFreeFly(dt: number): PlayerState {
    const lowestAt = (x: number, z: number) => terrainGroundY(x, z, this.scene.terrain) + FREE_FLY_CLEARANCE;
    const steps = Math.max(1, Math.ceil(dt / ENCOUNTER_STEP));
    let input = this.freeFlyInput ?? undefined;
    let player!: PlayerState;
    for (let index = 0; index < steps; index += 1) {
      this.accumulatedTime += dt / steps;
      player = this.freeFly.update(dt / steps, input, lowestAt);
      this.listen(player, this.accumulatedTime);
      // Look deltas are per frame, not per second: apply them only once.
      if (input) input = { ...input, lookDx: 0, lookDy: 0 };
    }
    return player;
  }

  private listen(player: PlayerState, time: number, lateBy = 0) {
    // Every object on the island is always live — music emerges from
    // spatial encounters regardless of which parcours plays.
    const candidates = this.objectsWithinReach(player.position);
    this.encounters = computeEncounters(player, candidates);
    this.audio.update(candidates, this.encounters, time, lateBy);

    const currentActive = new Set(this.encounters.filter((encounter) => encounter.field.intensity >= 0.2).map((encounter) => encounter.objectId));
    const newTriggers = [...currentActive].filter((id) => !this.previousActive.has(id));
    if (newTriggers.length > 0) {
      this.recentTriggers = [...newTriggers, ...this.recentTriggers].slice(0, 6);
    }
    this.activeObjects = [...currentActive];
    this.previousActive = currentActive;
  }

  /**
   * Objects whose field can be non-zero here, plus those just left behind: the
   * audio engine needs to see a field fall back to zero once to settle it.
   */
  private objectsWithinReach([x, y, z]: Vec3): SoundObject[] {
    const reached = new Set<SoundObject>();
    for (const object of this.scene.soundObjects) {
      const [ox, oy, oz] = object.transform.position;
      const reach = fieldReach(object.field);
      if ((ox - x) ** 2 + (oy - y) ** 2 + (oz - z) ** 2 <= reach * reach) reached.add(object);
    }
    const leaving = [...this.withinReach].filter((object) => !reached.has(object));
    this.withinReach = reached;
    return [...reached, ...leaving];
  }

  getObjects(): SoundObject[] {
    return this.scene.soundObjects;
  }

  /** Swaps in an edited island while the firefly carries on. */
  setScene(scene: IslandScene) {
    const time = this.playback.getTime();
    const { defaultPathId } = this.scene.settings;
    this.scene = { ...scene, settings: { ...scene.settings, defaultPathId } };
    this.playback.setPath(this.currentPath());
    this.playback.seek(time);
    this.withinReach.clear();
    this.settle();
  }

  /** Makes one stone sing on request, wherever the firefly is. */
  sing(objectId: string) {
    const object = this.scene.soundObjects.find(({ id }) => id === objectId);
    if (object) this.audio.triggerPreview(object);
  }

  dispose() {
    this.audio.dispose();
  }
}
