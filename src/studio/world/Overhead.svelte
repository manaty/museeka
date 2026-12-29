<script context="module" lang="ts">
  /** The way to touch a land is told until one has been touched. */
  let touched = false;
</script>

<script lang="ts">
  import { onDestroy } from "svelte";
  import { GESTURES, wishesOf } from "../../compose/advice";
  import { grow } from "../../compose/inspire";
  import { WORLDS, type Piece, type WorldId } from "../../compose/piece";
  import { moveTo, worldOf } from "../../compose/worlds";
  import { STAR } from "../compose/drawing";
  import { GLYPHS } from "../compose/glyphs";
  import type { Approach, Edit } from "../compose/tool";
  import { words } from "../compose/words";
  import { navigate } from "../router";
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
  /** A press on the land beside the open list only closes it: the workshop leaves alone what is already taken. */
  const onPress = (event: PointerEvent) => open && (event.target as Element).closest(".ground") && event.preventDefault();

  $: wishes = wishesOf(piece).filter(({ passage }) => passage >= 0);
  /** A theme drawn by hand is never touched: all the rest may grow by itself. */
  $: unfinished = wishes.some(({ gesture }) => gesture !== "theme");

  /** One button completes the piece, then takes it away: a double click only does the first. */
  function goFurther({ timeStamp }: MouseEvent) {
    if (unfinished) {
      edit(grow(piece, Math.random));
      grownAt = timeStamp;
    } else if (timeStamp - grownAt > 500) approach("loop");
  }
  let grownAt = -Infinity;

  /** A piece that bears the name of its world takes that of the next one. */
  function settleIn(world: WorldId) {
    const here = worldOf(piece);
    if (world !== here) edit({ ...moveTo(piece, world), name: piece.name === texts.worlds[here][0] ? texts.worlds[world][0] : piece.name });
    elsewhere.hidePopover();
  }
</script>

<svelte:window on:pointerdown|capture={onPress} />

<header>
  <h1 tabindex="-1">{piece.name || words.start.untitled}</h1>
  <div role="status">
    {#if !told}
      <p>{texts.hint}</p>
    {:else if wishes.length > 0}
      {@const { gesture, passage, id } = wishes[0]}
      <button class="wish" on:click={() => approach(gesture, { passage })} data-testid="wish">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
        <span><small>{texts.wish} : {words.gestures[gesture].name.toLowerCase()}</small>{words.remarks[id]}</span>
      </button>
    {:else}
      <p>{texts.whole}</p>
    {/if}
  </div>
</header>
<button class="surprise further" on:click={goFurther} data-testid={unfinished ? "grow" : "take"}>
  {#if unfinished}
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 12C12 7 8.5 5 4 5c0 5 3 7.5 8 7M12 14.5c0-4 3-6.5 8-6.5 0 4.5-3 7-8 6.5" /></svg>
    {texts.grow}
  {:else}
    {texts.take}
  {/if}
</button>

<button class="surprise move" popovertarget="elsewhere" data-testid="worlds">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5a6.5 6.5 0 1 0 .01 0M2.5 16.5C1 19 6 18.5 12 15S23 6.5 21.5 5s-4.5-.3-6.5.8" /></svg>
  {texts.move}
</button>
<div class="elsewhere" id="elsewhere" popover="auto" bind:this={elsewhere} on:toggle={(event) => (open = event.newState === "open")}>
  {#if open}
    <ul>
      {#each WORLDS as world}
        <li>
          <button aria-current={worldOf(piece) === world ? "true" : undefined} on:click={() => settleIn(world)} data-testid={`to-${world}`}>
            <Postcard {piece} {world} />
            <strong>{texts.worlds[world][0]}</strong>
          </button>
        </li>
      {/each}
      <li>
        <button on:click={() => navigate("compose", piece.id)} data-testid="to-drawings">
          <div class="postcard glyphs">
            {#each GESTURES as id}<svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[id]} /></svg>{/each}
          </div>
          <strong>{texts.drawings}</strong>
        </button>
      </li>
    </ul>
  {/if}
</div>
