<script lang="ts">
  import { LESSONS, PHRASE } from "../../compose/lessons";
  import { mix, rays, smooth } from "../compose/drawing";
  import { colorOf, litLessons } from "./progress";

  /** The phrase of the lessons in small, with the notes lit so far. */
  const lit = litLessons();
  const top = Math.max(...Object.values(PHRASE));
  const spots = LESSONS.map((id, index) => ({ id, x: mix(26, 374, index / (LESSONS.length - 1)), y: mix(170, 30, PHRASE[id] / top) }));
</script>

<svg class="phrase" viewBox="0 0 400 200" aria-hidden="true">
  <path d={smooth(spots)} />
  {#each spots as { id, x, y }}
    <g transform={`translate(${x} ${y})`} style={`--hue-color: ${colorOf(id)}`} class:lit={lit.has(id)}>
      <circle r={lit.has(id) ? 6 : 9} />
      {#if lit.has(id)}<path d={rays(20)} />{/if}
    </g>
  {/each}
</svg>
