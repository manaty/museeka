<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { GESTURES, remarksOn, type Gesture } from "../../compose/advice";
  import { canSurprise, surprise } from "../../compose/inspire";
  import type { Piece } from "../../compose/piece";
  import { setPassage } from "../../compose/tide";
  import { worldOf } from "../../compose/worlds";
  import { STAR } from "../compose/drawing";
  import { findPiece, keepPiece } from "../compose/pieces";
  import Start from "../compose/Start.svelte";
  import { words } from "../compose/words";
  import Workshop from "../compose/Workshop.svelte";
  import Overhead from "../world/Overhead.svelte";
  import { navigate, readRoute, readSubject } from "../router";

  /** One small drawing for each gesture. */
  const GLYPHS: Record<Gesture, string> = {
    light: "M2 17h20M6 17a6 6 0 0 1 12 0M12 5v2.5M4.6 9.6l1.8 1.8M19.4 9.6l-1.8 1.8",
    journey: "M2 19c1.2-5 7-5 8.2 0ZM14 9c1-4.3 6.5-4.3 7.5 0ZM11.5 15.5l.6-.8M13.6 12.7l.6-.8",
    theme: "M17 5.5a2.5 2.5 0 1 0 .01 0M14.5 9.5 4 20M13.5 6.5 6 11",
    stars: "M4 17l5-9 6 5 5-8M4 17h.01M9 8h.01M15 13h.01M20 5h.01",
    wheel: "M12 3a9 9 0 1 0 .01 0M12 3l7.8 13.5H4.2Z",
    tide: "M2 9c2.5-3.5 4.2-3.5 6.7 0s4.2 3.5 6.7 0 4.2-3.5 6.6 0M2 16.5c2.5-3.5 4.2-3.5 6.7 0s4.2 3.5 6.7 0 4.2-3.5 6.6 0",
    loop: "M12 12C7.5 9 8 3 12 3s4.5 6 0 9c5.2-1.8 9 3.2 6.4 6.2S10 17 12 12c-.5 5.4-6.2 7.6-8.2 4.3S6.8 10.3 12 12"
  };

  const WHOLE = "M2 18.5c2-7 5.5-7 8 0M8 14.5c2-6 6.5-9 9.5-1s3 5 4.5 5M2 18.5h20M6.5 5.5a2 2 0 1 0 .01 0";

  /** The same piece is a land at one address, and seven drawings at the other. */
  let land = false;
  let piece: Piece | null = null;
  /** The piece as this browser holds it. */
  let kept: Piece | null = null;
  /** A land may be seen whole, when no gesture is being made. */
  let gesture: Gesture | null = null;
  let workshop: Workshop;
  let notice = "";
  let keepTimer: ReturnType<typeof setTimeout> | undefined;

  $: next = gesture && GESTURES[GESTURES.indexOf(gesture) + 1];
  $: if (piece) keepSoon(piece);

  onMount(openAddress);
  onDestroy(keepNow);

  /** The address names the piece on the table, so that the browser's arrows go from one to the other. */
  function openAddress() {
    const route = readRoute();
    if (route !== "compose" && route !== "world") return;
    const id = readSubject();
    if (land !== (route === "world")) {
      land = !land;
      gesture = land ? null : gesture ?? "light";
    }
    if (piece && id === piece.id) return;
    put(id ? findPiece(id) : null);
    kept = piece;
    if (id && !piece) notice = words.notices.gone;
  }

  function open(id: string) {
    navigate(land ? "world" : "compose", id);
    openAddress(); // it may already have been the address, of a piece that was gone
  }

  function put(next: Piece | null) {
    notice = "";
    keepNow();
    piece = next;
    gesture = land ? null : "light";
  }

  async function begin(start: Piece) {
    put(start);
    keepNow();
    navigate(land ? "world" : "compose", start.id);
    await tick();
    void workshop.play();
  }

  function keepSoon(_changed: Piece) {
    clearTimeout(keepTimer);
    keepTimer = setTimeout(keepNow, 500);
  }

  /** Writes what has changed, and nothing else: another tab may hold a more recent version. */
  function keepNow() {
    clearTimeout(keepTimer);
    if (!piece || piece === kept) return;
    if (keepPiece(piece)) kept = piece;
    else notice = words.notices.room;
  }

  /** What is done to the same piece in another tab is seen here. */
  function catchUp() {
    const other = piece && findPiece(piece.id);
    if (other && other.updatedAt > piece!.updatedAt) piece = kept = other;
  }
</script>

<svelte:window on:hashchange={openAddress} on:pagehide={keepNow} on:storage={catchUp} />

{#if !piece}
  <Start {notice} {land} onStart={begin} onPiece={open} />
{:else}
  <Workshop bind:this={workshop} bind:piece bind:gesture bind:notice {land}>
    <svelte:fragment slot="top" let:lit let:section let:passage let:cell>
      {#if gesture && piece}
        <header>
          <h1 tabindex="-1">{words.gestures[gesture].title}</h1>
          <p class="aside">{land ? words.land.secret(gesture, worldOf(piece)) : words.gestures[gesture].secret}</p>
        </header>
        {#if canSurprise(gesture) && cell === null}
          <button class="surprise" on:click={() => gesture && workshop.editLit(surprise(gesture, lit, section, Math.random))} data-testid="surprise">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9ZM19 16.5v4M17 18.5h4" /></svg>
            {words.surprise}
          </button>
        {/if}
        {#if land && gesture === "light" && piece.tide.length > 1}
          <label class="tick">
            <input type="checkbox" checked={Boolean(piece.tide[passage].mode)} on:change={(event) => piece && workshop.edit(setPassage(piece, passage, { mode: event.currentTarget.checked ? lit.mode : undefined }))} data-testid="own-light" />
            {words.land.own}
          </label>
        {/if}
      {/if}
    </svelte:fragment>

    <svelte:fragment slot="bottom" let:lit let:section>
      {@const remarks = gesture ? remarksOn(gesture, lit, section) : []}
      {#if remarks.length > 0}
        <section class="remarks">
          <h2>{words.remarks.title}</h2>
          <ul data-testid="remarks">
            {#each remarks as { id, ok } (id)}
              <li class:ok>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
                {words.remarks[id]}
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if next}
        <div class="actions pinned">
          <button class="main" on:click={() => (gesture = next)} data-testid="next">{words.next(words.gestures[next].name.toLowerCase())}</button>
        </div>
      {/if}
    </svelte:fragment>

    <svelte:fragment slot="sky" let:approach>
      {#if piece}<Overhead {piece} edit={(changed) => workshop.edit(changed)} {approach} />{/if}
    </svelte:fragment>

    <nav class="rail" slot="rail" let:lit let:section aria-label={words.gesturesLabel}>
      <button aria-current={gesture === null ? "step" : undefined} on:click={() => (land ? (gesture = null) : piece && navigate("world", piece.id))} data-testid="gesture-land">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={WHOLE} /></svg>
        <span>{words.land.name}</span>
      </button>
      {#each GESTURES as id}
        {@const done = remarksOn(id, lit, section)}
        <button aria-current={id === gesture ? "step" : undefined} on:click={() => (gesture = id)} data-testid={`gesture-${id}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[id]} /></svg>
          <span>{words.gestures[id].name}</span>
          {#if done.length > 0 && done.every(({ ok }) => ok)}<i aria-hidden="true"></i>{/if}
        </button>
      {/each}
    </nav>
  </Workshop>
{/if}
