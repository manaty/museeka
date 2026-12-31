<script lang="ts">
  import Firefly from "../compose/Firefly.svelte";

  /** The firefly in a picture of its own, so that nothing under it is painted again when it moves. */
  export let x: number;
  export let y: number;
</script>

<svg class="light" viewBox="-30 -30 60 60" style={`transform: translate(${x}px, ${y}px)`} aria-hidden="true"><Firefly x={0} y={0} size={6} /></svg>
