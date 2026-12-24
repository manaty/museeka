<script lang="ts">
  import type { Piece } from "../../compose/piece";
  import { rosetteOf } from "./rosette";

  export let piece: Piece;
  /** Where the music is, from 0 to 1. */
  export let turn: number | null = null;

  $: rosette = rosetteOf(piece);
</script>

<svg class="rosette" viewBox="-102 -102 204 204" aria-hidden="true">
  {#each rosette.petals as petal}<path class="petal" d={petal} />{/each}
  {#each rosette.chords as { shape, color }}<path d={shape} fill={color} />{/each}
  {#each rosette.threads as thread}<path class="thread" d={thread} />{/each}
  {#each rosette.notes as { shape, color, from, to }}<path class="note" class:sounding={turn !== null && turn >= from && turn < to} d={shape} stroke={color} />{/each}
  {#each rosette.beats as { x, y, size }}<circle class="beat" cx={x} cy={y} r={size} />{/each}
  <slot />
</svg>
