<script context="module" lang="ts">
  /** The way to touch a land is told until one has been touched. */
  let touched = false;
</script>

<script lang="ts">
  import { onDestroy } from "svelte";
  import { GESTURES, remarksOn } from "../../compose/advice";
  import { grow } from "../../compose/inspire";
  import { WORLDS, type Piece } from "../../compose/piece";
  import { moveTo, worldOf } from "../../compose/worlds";
  import { STAR } from "../compose/drawing";
  import type { Approach, Edit } from "../compose/tool";
  import { words } from "../compose/words";
  import Postcard from "./Postcard.svelte";

  /** What is said over a land seen whole: its name, what its music still longs for, and the way to other worlds. */
  export let piece: Piece;
  export let edit: Edit;
  export let approach: Approach;

  const texts = words.land;
  const opened = piece;
  let told = touched;
  $: told ||= piece !== opened;
  onDestroy(() => (touched = true));

  let elsewhere: HTMLElement;
  let open = false;

  /** A theme drawn by hand is never touched: all the rest may grow by itself. */
  $: unfinished = wishes.some(({ gesture }) => gesture !== "theme");
  $: wishes = GESTURES.flatMap((gesture) =>
    piece.sections.flatMap((_, section) => remarksOn(gesture, piece, section).flatMap(({ id, ok }) => (ok ? [] : [{ gesture, section, id }])))
  );
</script>

<header>
  <h1 tabindex="-1">{piece.name || words.start.untitled}</h1>
  {#if !told}
    <p>{texts.hint}</p>
  {:else if wishes.length > 0}
    {@const { gesture, section, id } = wishes[0]}
    <button class="wish" on:click={() => approach(gesture, { passage: Math.max(0, piece.tide.findIndex((passage) => passage.section === section)) })} data-testid="wish">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
      <span><small>{texts.wish} : {words.gestures[gesture].name.toLowerCase()}</small>{words.remarks[id]}</span>
    </button>
  {:else}
    <p>{texts.whole}</p>
  {/if}
</header>
{#if unfinished}
  <button class="surprise further" on:click={() => edit(grow(piece, Math.random))} data-testid="grow">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 12C12 7 8.5 5 4 5c0 5 3 7.5 8 7M12 14.5c0-4 3-6.5 8-6.5 0 4.5-3 7-8 6.5" /></svg>
    {texts.grow}
  </button>
{:else}
  <button class="surprise further" on:click={() => approach("loop")} data-testid="take">{texts.take}</button>
{/if}

<button class="surprise move" popovertarget="elsewhere" data-testid="worlds">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5a6.5 6.5 0 1 0 .01 0M2.5 16.5C1 19 6 18.5 12 15S23 6.5 21.5 5s-4.5-.3-6.5.8" /></svg>
  {texts.move}
</button>
<div class="elsewhere" id="elsewhere" popover="auto" bind:this={elsewhere} on:toggle={(event) => (open = event.newState === "open")}>
  {#if open}
    <ul>
      {#each WORLDS as world}
        <li>
          <button
            aria-current={worldOf(piece) === world ? "true" : undefined}
            on:click={() => {
              edit(moveTo(piece, world));
              elsewhere.hidePopover();
            }}
            data-testid={`to-${world}`}
          >
            <Postcard {piece} {world} />
            <strong>{texts.worlds[world][0]}</strong>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>
