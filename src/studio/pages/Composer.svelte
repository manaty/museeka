<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { GESTURES, remarksOn, type Gesture } from "../../compose/advice";
  import { canSurprise, surprise } from "../../compose/inspire";
  import type { Piece } from "../../compose/piece";
  import { setPassage } from "../../compose/tide";
  import { worldOf } from "../../compose/worlds";
  import { STAR } from "../compose/drawing";
  import { GLYPHS, WHOLE } from "../compose/glyphs";
  import { findPiece, keepPiece } from "../compose/pieces";
  import Start from "../compose/Start.svelte";
  import { words } from "../compose/words";
  import { provideNotes } from "../compose/notes";
  import Choir from "../compose/Choir.svelte";
  import Interpretation from "../compose/Interpretation.svelte";
  import { tr } from "../compose/interpret";
  import Workshop from "../compose/Workshop.svelte";
  import Overhead from "../world/Overhead.svelte";
  import { navigate, readRoute, readSubject } from "../router";

  /** The same piece is a land at one address, and seven drawings at the other. */
  let land = false;
  provideNotes();
  let piece: Piece | null = null;
  /** The piece as this browser holds it. */
  let kept: Piece | null = null;
  /** A land may be seen whole, when no gesture is being made. */
  let gesture: Gesture | null = null;
  let workshop: Workshop;
  let choir: number | null = null;
  let interpreting: number | null = null;
  let notice = "";
  let keepTimer: ReturnType<typeof setTimeout> | undefined;

  $: next = gesture && GESTURES[GESTURES.indexOf(gesture) + 1];
  $: if (piece) keepSoon(piece);

  onMount(openAddress);
  onDestroy(keepNow);

  /** The address names the piece on the table, so that the browser's arrows go from one to the other. */
  function openAddress() {
    choir = null;
    interpreting = null;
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
      <button data-testid="interpret" on:click={()=>{interpreting=workshop.selectedPassage();workshop.quiet()}} title={tr("Interpréter","Interpret")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 15Q8 1 13 12T22 6M3 20h18"/><circle cx="8" cy="8" r="2"/></svg>
        <span>{tr("Interpréter","Interpret")}</span>
      </button>
      <button data-testid="choir" on:click={()=>{choir=workshop.selectedPassage();workshop.quiet()}} title={tr("Voix et chœur","Voices and choir")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3"/><circle cx="4.5" cy="9" r="2"/><circle cx="19.5" cy="9" r="2"/><path d="M6 20v-3a6 6 0 0 1 12 0v3M1 18v-2q1-4 6-3m10 0q5-1 6 3v2M10 16l2 1 2-1"/></svg>
        <span>{tr("Chœur","Choir")}</span>
      </button>
    </nav>
  </Workshop>
  {#if choir!==null}
    <Choir {piece} passage={choir} close={()=>choir=null} apply={next=>{workshop.edit(next);choir=null}}/>
  {/if}
  {#if interpreting!==null}
    <Interpretation {piece} passage={interpreting} close={()=>interpreting=null} apply={next=>{workshop.edit(next);interpreting=null}}/>
  {/if}
{/if}
