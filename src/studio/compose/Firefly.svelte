<script lang="ts">
  /** The guide of the island shows where the music is, whatever the drawing. */
  export let x: number;
  export let y: number;
  export let size = 5;
</script>

<g class="firefly" transform={`translate(${x} ${y})`} aria-hidden="true">
  <circle class="halo" r={size * 4.2} />
  <circle class="halo" r={size * 2.2} />
  <circle class="body" r={size} />
</g>
