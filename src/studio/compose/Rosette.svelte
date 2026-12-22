<script lang="ts">
  import type { Piece } from "../../compose/piece";
  import { rosetteOf } from "./rosette";

  export let piece: Piece;

  $: rosette = rosetteOf(piece);
</script>

<svg class="rosette" viewBox="-102 -102 204 204" aria-hidden="true">
  {#each rosette.petals as petal}<path class="petal" d={petal} />{/each}
  {#each rosette.chords as { shape, color }}<path d={shape} fill={color} />{/each}
  {#each rosette.threads as thread}<path class="thread" d={thread} />{/each}
  {#each rosette.notes as { shape, color }}<path class="note" d={shape} stroke={color} />{/each}
  {#each rosette.beats as { x, y, size }}<circle class="beat" cx={x} cy={y} r={size} />{/each}
  <slot />
</svg>
