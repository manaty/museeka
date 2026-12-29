import * as THREE from "three";
import type { Path3D, PlayerState } from "../core/types";
import { SongRibbon, type ParticleSystem } from "./effects";

/** The light of a firefly that plays alone. */
export const FIREFLY_COLOR = new THREE.Color("#ffdf8a");
/** How bright one stays, among others, while it has nothing to play. */
const DIM = 0.45;

export type FireflyOptions = {
  /** Picture of a glow, shared by all. */
  glow: THREE.Texture;
  /** Among others it keeps the colour it wears. Alone, it takes that of each note. */
  among: boolean;
  /** Less than 1 where many together would melt into one light. */
  size?: number;
  /** Where its bobbing begins, in radians. */
  phase?: number;
};

/** A firefly in flight: its glow, the dust it leaves and the ribbon it draws in the air. */
export class Firefly {
  readonly figure = new THREE.Group();
  readonly ribbon: SongRibbon;
  /** What it glows in now. */
  readonly color: THREE.Color;
  /** What it glows in between two notes. */
  private rest = FIREFLY_COLOR;
  private readonly among: boolean;
  private readonly size: number;
  private readonly phase: number;
  private readonly halo: THREE.Sprite;
  private readonly heart: THREE.Sprite;
  private pulse = 0;
  private lit = 1;
  /** Where it last left dust. */
  private readonly before = new THREE.Vector3(Number.NaN, 0, 0);

  constructor(path: Path3D, { glow, among, size = 1, phase = 0 }: FireflyOptions) {
    this.among = among;
    this.color = this.rest.clone();
    this.size = size;
    this.phase = phase;
    this.ribbon = new SongRibbon(path);
    const sprite = (color: THREE.ColorRepresentation, width: number, opacity: number, depthTest = true) => {
      const result = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glow, color, opacity, depthTest, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
      );
      result.scale.setScalar(width);
      result.renderOrder = 5;
      return result;
    };
    // The halo shines through whatever stands in front, so the eye never loses it.
    this.halo = sprite(this.color, 8.5, 0.8, false);
    this.heart = sprite("#fffbe8", 3, 1);
    this.figure.add(this.halo, this.heart, sprite("#fff3cf", 1.8, 0.7, false));
  }

  /** Changes what it glows in between two notes, and the ribbon drawn so far. */
  wear(color: THREE.Color) {
    if (!color.equals(this.rest)) this.ribbon.repaint();
    this.rest = color;
    this.color.copy(color);
    this.heart.material.color.set("#fffbe8").lerp(color, 0.6);
  }

  /** Lights up for a note that sounds in this colour. */
  sing(color: THREE.Color) {
    if (!this.among) this.color.copy(color);
    this.pulse = 1;
    this.lit = 1;
  }

  /** Goes back to the start of the song and lifts the pen off the ribbon. */
  restart() {
    this.color.copy(this.rest);
    this.ribbon.advance(0, this.color);
    this.vanish();
  }

  /** Leaves no dust between here and where it is seen next. */
  vanish() {
    this.before.x = Number.NaN;
  }

  fly({ position: [x, y, z], time }: PlayerState, now: number, dt: number, particles: ParticleSystem) {
    this.pulse *= Math.exp(-dt * 5);
    if (this.among) this.lit += (DIM - this.lit) * (1 - Math.exp(-dt * 0.5));
    this.figure.position.set(x, y + Math.sin(now * 4 + this.phase) * 0.12, z);
    this.figure.scale.setScalar(this.size * (0.7 + 0.3 * this.lit) * (1 + this.pulse * 0.55));
    this.color.lerp(this.rest, 1 - Math.exp(-dt * 0.7));
    this.halo.material.color.copy(this.color).multiplyScalar(this.lit);
    this.heart.material.opacity = this.lit;
    this.ribbon.advance(time, this.color);
    this.leaveDust(now, particles);
  }

  /** Dust is laid by distance, not by frame, so it is even at any frame rate. */
  private leaveDust(now: number, particles: ParticleSystem) {
    const { before, figure, color, lit } = this;
    if (Number.isFinite(before.x)) {
      const travel = figure.position.distanceTo(before);
      const count = travel > 25 ? 0 : Math.min(8, Math.ceil(travel / 0.4));
      const spot = new THREE.Vector3();
      const drift = new THREE.Vector3();
      for (let index = 0; index < count; index += 1) {
        spot.lerpVectors(before, figure.position, (index + Math.random()) / count);
        drift.set(Math.random() - 0.5, Math.random() * 0.7 - 0.5, Math.random() - 0.5).multiplyScalar(1.5);
        particles.emit(spot, drift, color, 0.75 * lit, 0.9 + Math.random() * 1.1, 0.35 + Math.random() * 0.4, now);
      }
    }
    before.copy(figure.position);
  }

  dispose() {
    this.ribbon.dispose();
    this.figure.traverse((child) => child instanceof THREE.Sprite && child.material.dispose());
  }
}
