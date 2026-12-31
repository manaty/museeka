<script lang="ts">
  import { onDestroy } from "svelte";
  import type { Piece } from "../../compose/piece";
  import { STAR } from "../compose/drawing";

  /** What has to become true of a piece. Each star lights up as soon as it is. */
  export let goals: Record<string, (piece: Piece) => boolean>;
  export let texts: Record<string, string>;
  export let piece: Piece;
  /** Told once, when all of them are lit. */
  export let onMet: () => void;

  /** Milliseconds they must stay lit: a hand that is still moving has not chosen yet. */
  const SETTLE = 700;

  let met = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $: marks = Object.entries(goals).map(([goal, reached]) => ({ goal, ok: reached(piece) }));
  $: settle(!met && marks.every(({ ok }) => ok), piece);

  onDestroy(() => clearTimeout(timer));

  function settle(ready: boolean, _piece: Piece) {
    clearTimeout(timer);
    if (ready)
      timer = setTimeout(() => {
        met = true;
        onMet();
      }, SETTLE);
  }
</script>

<ul class="goals" data-testid="goals">
  {#each marks as { goal, ok } (goal)}
    <li class:ok>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
      {texts[goal]}
    </li>
  {/each}
</ul>
