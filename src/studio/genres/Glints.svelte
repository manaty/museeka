<script lang="ts">
  import type { Point } from "../compose/drawing";

  /**
   * Glints that drift with the water. Each is a tiny picture of its own on the way of a stream: were they
   * drawn with the streams, some browsers would paint the whole river again at every step.
   */
  export let streams: Array<{ path: string; ends: [Point, Point]; near?: boolean }>;
  /** Whether only the streams nearby glint. */
  export let narrowed = false;

  /** In pixels: the room each glint takes, so that short streams have none, and how far one goes in a second. */
  const ROOM = 120;
  const SPEED = 24;
  /** Turns that never fall into step with each other. */
  const GOLDEN = 0.618;

  $: glints = streams.flatMap(({ path, ends: [from, to], near = false }, stream) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.floor(length / ROOM);
    return Array.from({ length: count }, (_, index) => {
      const share = (stream * GOLDEN + (index + ((index * GOLDEN) % 1) * 0.6) / count) % 1;
      const seconds = length / SPEED;
      return { near, style: `offset-path: path("${path}"); animation-duration: ${seconds.toFixed(1)}s; animation-delay: ${(-share * seconds).toFixed(1)}s; --aside: ${index % 2 ? 0.07 : -0.06}` };
    });
  });
</script>

<div class="glints" class:narrowed aria-hidden="true">{#each glints as { near, style }}<i class:near {style}></i>{/each}</div>
