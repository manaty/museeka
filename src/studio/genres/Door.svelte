<script lang="ts">
  import { GENRES } from "../../compose/genres";
  import { foundGenres } from "../learn/progress";
  import { riverIn, waterOf } from "./river";
  import Waters from "./Waters.svelte";
  import { words } from "./words";

  /** The river in small, with a light on every stop already learnt. */
  const found = foundGenres();
  const [width, height] = [1160, 540];
  const river = riverIn(width, height);
</script>

<a class="door" href="#/learn/genres" style={`--radius: ${river.radius}px`} data-testid="to-genres">
  <Waters streams={river.streams} {width} {height}>
    {#each GENRES as id}
      {@const { x, y } = river.stops[id]}
      <circle class:found={found.has(id)} cx={x} cy={y} r={river.radius * 0.62} style={`--water: ${waterOf(id)}`} />
    {/each}
  </Waters>
  <strong>{words.map.title}</strong>
  <span>{words.map.door}</span>
</a>
