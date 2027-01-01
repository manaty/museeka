<script lang="ts">
  import type { Moment, Music } from "./music";
  import type { Picture } from "./pictures/sheet";

  /** The way into one of the tools. Through its arch, one sees what it does with the music of the sky. */
  export let id: string;
  export let href: string;
  export let name: string;
  export let about: string;
  export let hue: number;
  export let picture: Picture;
  /** Called when someone goes in, in this page or in another tab. */
  export let onEnter: () => void = () => {};
  /** Called when someone comes near, then when they leave. */
  export let onNear: (near: boolean) => void = () => {};

  let arch: HTMLElement;
  let canvas: HTMLCanvasElement;
  let [width, height] = [0, 0];

  /** Where the door stands on the screen. */
  export const box = () => arch.getBoundingClientRect();

  export function paint(music: Music, moment: Moment, density: number) {
    if (!canvas || !width || !height) return;
    const [wide, high] = [Math.round(width * density), Math.round(height * density)];
    if (canvas.width !== wide || canvas.height !== high) [canvas.width, canvas.height] = [wide, high];
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(wide / 100, 0, 0, wide / 100, 0, 0);
    picture({ ctx, tall: (100 * height) / width }, music, moment);
  }
</script>

<li class="door" style={`--hue: ${hue}`}>
  <a
    {href}
    on:click={onEnter}
    on:auxclick={onEnter}
    on:contextmenu={onEnter}
    on:pointerenter={(event) => event.pointerType === "mouse" && onNear(true)}
    on:pointerleave={() => onNear(false)}
    on:focus={() => onNear(true)}
    on:blur={() => onNear(false)}
    data-testid={`door-${id}`}
  >
    <span class="arch" bind:this={arch}>
      <span class="pane" bind:clientWidth={width} bind:clientHeight={height}><canvas bind:this={canvas} aria-hidden="true"></canvas></span>
    </span>
    <strong>{name}</strong>
    <span class="about">{about}</span>
  </a>
  <slot />
</li>
