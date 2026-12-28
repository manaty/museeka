<script lang="ts">
  import type { Piece, WorldId } from "../../compose/piece";
  import { worldOf } from "../../compose/worlds";
  import { paintPostcard, soon } from "./postcard";

  /** A piece as a small landscape, in its own world or in another. */
  export let piece: Piece;
  export let world: WorldId = worldOf(piece);

  let canvas: HTMLCanvasElement | undefined;
  let width = 0;

  $: if (canvas && width) paint(piece, world);

  function paint(piece: Piece, world: WorldId) {
    soon(() => canvas && paintPostcard(canvas, piece, world, width * Math.min(2, window.devicePixelRatio || 1)));
  }
</script>

<div class="postcard" bind:clientWidth={width}><canvas bind:this={canvas} aria-hidden="true"></canvas></div>
