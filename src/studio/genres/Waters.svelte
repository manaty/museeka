<script lang="ts">
  import { waterOf, type Stream } from "./river";
  import "./genres.css";

  /** The streams of the river, each in the colours of the two stops it joins. Those nearby stand out. */
  export let streams: Array<Stream & { near?: boolean }>;
  export let width: number;
  export let height: number;
  /** Whether the other streams fade. */
  export let narrowed = false;
</script>

<svg class="waters" class:narrowed viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
  <defs>
    {#each streams as { from, to, ends: [start, end] }, index}
      <linearGradient id={`water-${index}`} gradientUnits="userSpaceOnUse" x1={start.x} y1={start.y} x2={end.x} y2={end.y}>
        <stop offset="0" stop-color={waterOf((from ?? to)!)} stop-opacity={from ? 1 : 0} />
        <stop offset="1" stop-color={waterOf((to ?? from)!)} stop-opacity={to ? 1 : 0} />
      </linearGradient>
    {/each}
  </defs>
  {#each streams as { path, near }, index}<path class="stream" class:near d={path} stroke={`url(#water-${index})`} />{/each}
  <slot />
</svg>
