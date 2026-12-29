<script lang="ts">
  import { onMount } from "svelte";
  import { catchPulse } from "../../compose/ear/pulse";
  import type { Piece } from "../../compose/piece";
  import { barOf, stepSeconds } from "../../compose/rhythm";
  import { mix, type Room } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { words } from "./words";

  /** A rhythm tapped anywhere on the drawing: the firefly leaps, and lands at each tap. */
  export let piece: Piece;
  /** Bars the rhythm may last. */
  export let most: 1 | 2;
  export let room: Room;
  export let ground: number;
  /** Receives the lengths of the hops, as themes count them. */
  export let onRhythm: (rhythm: number[], span: 1 | 2) => void;
  export let onClose: () => void;

  const texts = words.ear;
  let pad: HTMLButtonElement;
  /** Seconds. */
  let taps: number[] = [];
  let now = 0;

  $: bar = barOf(piece.meter) * stepSeconds(piece.meter, piece.tempo);
  /** The silence that ends a rhythm. */
  $: patience = Math.min(2.4, Math.max(1.2, bar * 0.8));
  $: last = taps[taps.length - 1] ?? now;
  $: shown = Math.max(bar * most, now - (taps[0] ?? now));
  $: x = (time: number) => mix(room.left + 20, room.right - 20, (time - (taps[0] ?? now)) / shown);
  $: top = Math.min(150, (ground - room.top) * 0.4);
  /** The firefly rises after each tap, and waits in the air for the next one. */
  $: rise = taps.length ? top * (1 - Math.exp(-(now - last) / 0.18)) : 0;

  onMount(() => {
    pad.focus();
    let frame = requestAnimationFrame(function follow(time) {
      frame = requestAnimationFrame(follow);
      now = Math.max(now, time / 1000);
      if (taps.length > 1 && (now - last > patience || now - taps[0] > bar * most * 1.8)) finish();
    });
    return () => cancelAnimationFrame(frame);
  });

  function tap(event: Event) {
    event.preventDefault();
    now = Math.max(now, event.timeStamp / 1000);
    taps = [...taps, now];
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault(); // the page stays where it is
      onClose();
    } else if (!event.repeat && (event.key === " " || event.key === "Enter")) tap(event);
  }

  function finish() {
    const { starts, span } = catchPulse(taps, piece, most);
    onRhythm(starts.map((at, index) => (starts[index + 1] ?? span * barOf(piece.meter)) - at), span);
  }

  const hop = (from: number, to: number) => `M${from} ${ground}Q${(from + to) / 2} ${ground - Math.min(top, (to - from) * 1.1) * 2} ${to} ${ground}`;
</script>

<div class="ear" data-testid="tap-pad">
  <button class="pad" bind:this={pad} aria-label={`${texts.tapping} ${texts.byKey}`} on:pointerdown={(event) => event.button === 0 && tap(event)} on:keydown={onKeydown}>
    <svg class="drawing" aria-hidden="true">
      <line class="ground" x1={room.left} x2={room.right} y1={ground} y2={ground} />
      {#each taps as time, index}
        {#if index > 0}<path class="leap" d={hop(x(taps[index - 1]), x(time))} />{/if}
        <circle class="ripple" cx={x(time)} cy={ground} r="6" />
        <circle class="landing" cx={x(time)} cy={ground} r="6" />
      {/each}
      <Firefly x={x(now)} y={ground - rise} size={7} />
    </svg>
  </button>
  <p>{texts.tapping} <small class="by-key">{texts.byKey}</small></p>
  <div class="answers">
    <button on:click={() => onClose()} data-testid="ear-cancel">{texts.cancel}</button>
    {#if taps.length > 1}<button class="solid" on:click={finish} data-testid="ear-done">{texts.done}</button>{/if}
  </div>
</div>
