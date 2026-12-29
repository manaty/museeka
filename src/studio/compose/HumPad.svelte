<script lang="ts">
  import { onMount } from "svelte";
  import { listenTo } from "../../compose/ear/microphone";
  import { catchTheme, notesOf, type Heard } from "../../compose/ear/voice";
  import type { Piece } from "../../compose/piece";
  import { barOf, stepSeconds } from "../../compose/rhythm";
  import { mod } from "../../compose/theory";
  import type { ThemeNote } from "../../compose/theme";
  import { mix, tint, type Room } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { words } from "./words";

  /** A theme hummed to the microphone: the firefly follows the voice, and leaves its light where it went. */
  export let piece: Piece;
  /** Bars the theme may last. */
  export let most: 1 | 2;
  export let room: Room;
  export let ground: number;
  export let onTheme: (theme: ThemeNote[], span: 1 | 2) => void;
  /** Closes the pad, with a word when something went wrong. */
  export let onClose: (problem?: string) => void;

  const texts = words.ear;
  /** Seconds before giving up on a silent microphone. */
  const SILENT = 9;

  let pad: HTMLDivElement;
  let track: Heard[] = [];
  /** The moments drawn: those where the voice holds a note. */
  let trail: Array<Heard & { midi: number }> = [];
  let listening = false;
  let loud = 0;

  $: bar = barOf(piece.meter) * stepSeconds(piece.meter, piece.tempo);
  $: patience = Math.min(2.4, Math.max(1.2, bar * 0.8));
  $: now = track[track.length - 1]?.time ?? 0;
  $: start = trail[0]?.time ?? now;
  $: shown = Math.max(bar * most, now - start);
  $: x = (time: number) => mix(room.left + 20, room.right - 20, (time - start) / shown);
  $: heights = trail.map(({ midi }) => midi);
  $: [low, high] = [Math.min(...heights), Math.max(...heights)];
  $: scale = (ground - room.top - 90) / Math.max(12, high - low);
  $: y = (midi: number) => (ground + room.top + 40) / 2 - (midi - (low + high) / 2) * scale;

  onMount(() => {
    let left = false;
    let stop = () => {};
    pad.focus();
    listenTo(hear).then(
      (close) => {
        if (left) return close();
        stop = close;
        listening = true;
      },
      () => left || onClose(texts.closed)
    );
    return () => {
      left = true;
      stop();
    };
  });

  function hear(heard: Heard) {
    track = [...track, heard];
    loud = heard.loud;
    const before = track[track.length - 2]?.midi ?? null;
    if (heard.midi !== null && heard.loud > 0.004 && before !== null && Math.abs(before - heard.midi) < 1) trail = [...trail, { ...heard, midi: heard.midi }];
    const last = trail[trail.length - 1]?.time;
    if (last === undefined ? heard.time - track[0].time > SILENT : heard.time - last > patience || heard.time - trail[0].time > bar * most * 1.8) finish();
  }

  function finish() {
    const notes = notesOf(track);
    if (notes.length < 2) return onClose(texts.nothing);
    const { theme, span } = catchTheme(notes, piece, most);
    onTheme(theme, span);
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.preventDefault(); // the page stays where it is
    onClose();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="ear" bind:this={pad} tabindex="-1" role="group" aria-label={texts.humming} on:keydown={onKeydown} data-testid="hum-pad">
  <svg class="drawing" aria-hidden="true">
    <line class="ground" x1={room.left} x2={room.right} y1={ground} y2={ground} />
    {#each trail as { time, midi, loud }}
      <circle cx={x(time)} cy={y(midi)} r={3 + Math.min(6, loud * 30)} fill={tint(mod(Math.round(midi), 12), 0.84, 0.14)} />
    {/each}
    {#if listening}
      {@const singing = trail.length > 0 && now - trail[trail.length - 1].time < 0.1}
      <Firefly x={x(now)} y={singing ? y(trail[trail.length - 1].midi) : ground} size={5 + Math.min(5, loud * 40)} />
    {/if}
  </svg>
  <p aria-live="polite">{listening ? texts.humming : texts.opening} <small>{texts.kept}</small></p>
  <div class="answers">
    <button on:click={() => onClose()} data-testid="ear-cancel">{texts.cancel}</button>
    {#if trail.length > 20}<button class="solid" on:click={finish} data-testid="ear-done">{texts.done}</button>{/if}
  </div>
</div>
