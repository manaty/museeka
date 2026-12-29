<script lang="ts">
  import type { Piece, WorldId } from "../../compose/piece";
  import { worldOf } from "../../compose/worlds";
  import { paintPostcard, soon } from "./postcard";

  /** A piece as a small landscape, in its own world or in another. */
  export let piece: Piece;
  export let world: WorldId = worldOf(piece);

  let canvas: HTMLCanvasElement | undefined;
  let [width, height] = [0, 0];

  $: if (canvas && width && height) paint(piece, world, { width, height });

  function paint(piece: Piece, world: WorldId, card: { width: number; height: number }) {
    soon(() => canvas && paintPostcard(canvas, piece, world, card));
  }
</script>

<div class="postcard" bind:clientWidth={width} bind:clientHeight={height}><canvas bind:this={canvas} aria-hidden="true"></canvas></div>
