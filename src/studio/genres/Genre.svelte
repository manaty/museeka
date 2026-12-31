<script lang="ts">
  import { tick } from "svelte";
  import type { Gesture } from "../../compose/advice";
  import { exerciseOf } from "../../compose/exercises";
  import { childrenOf, dress, FACETS, GENRES, outfitOf, PARENTS, sameWord, type FacetId, type GenreId } from "../../compose/genres";
  import { newPieceId, type Piece } from "../../compose/piece";
  import Lean from "../compose/Lean.svelte";
  import type { Instrument } from "../compose/listening";
  import { keepPiece } from "../compose/pieces";
  import { words as composer } from "../compose/words";
  import Workshop from "../compose/Workshop.svelte";
  import { glide } from "../glide";
  import Goals from "../learn/Goals.svelte";
  import { findGenre, foundGenres } from "../learn/progress";
  import { words as lessons } from "../learn/words";
  import { navigate } from "../router";
  import { waterOf } from "./river";
  import { words } from "./words";
  import "../learn/learn.css";
  import "./genres.css";

  export let id: GenreId;

  /** Where each habit is best seen. */
  const DRAWINGS: Record<FacetId, Gesture> = { beat: "wheel", chords: "journey", phrase: "stars", band: "tide" };

  const texts = words.genres[id];
  const index = GENRES.indexOf(id);
  const next = GENRES[index + 1];
  const exercise = exerciseOf(id);

  let innerWidth = 0;
  let workshop: Workshop;
  let rail: HTMLElement;
  let kept: HTMLElement;
  let trait: HTMLElement;
  let playing = false;
  let notice = "";
  /** First the genre is taken apart, then the learner puts it back together. */
  let scene: "habits" | "model" | "mine" = "habits";
  /** The habits it still wears, and the one being looked at: first the one that says the most. */
  let worn: FacetId[] = [...FACETS];
  let facet: FacetId = exercise.gesture === "journey" ? "chords" : exercise.gesture === "wheel" || exercise.gesture === "tide" ? "beat" : "phrase";
  let gesture = DRAWINGS[facet];
  let resting: Instrument[] = [];
  let piece = dress(outfitOf(id), exercise.model.id, texts.name);
  let mine = exercise.start;
  let learned = false;
  let found = foundGenres();

  $: if (scene === "mine") mine = piece;

  // The thread turns to this stop, and again when the screen turns.
  $: if (rail && innerWidth) rail.querySelector("[aria-current]")!.scrollIntoView({ block: "nearest", inline: "center" });

  /** Those who rest on the wheel come back when it goes: no other drawing could call them. */
  function draw(next: Gesture) {
    if (next !== gesture) resting = [];
    gesture = next;
  }

  /** Shows a habit. Its drawing brings a new panel, which opens where the last one was, with the same button in hand. */
  async function look(each: FacetId, button: string) {
    const { scrollTop } = trait.closest(".panel")!;
    facet = each;
    draw(DRAWINGS[each]);
    await tick();
    trait.closest(".panel")!.scrollTop = scrollTop;
    document.getElementById(button)!.focus({ preventScroll: true });
  }

  /** On a low screen, the text of a habit starts below the edge. */
  async function read(each: FacetId) {
    await look(each, `look-${each}`);
    trait.scrollIntoView({ block: "nearest", behavior: glide() });
  }

  /** Takes a habit off, or puts it back on. The tune goes on from the same word. */
  function wear(each: FacetId) {
    worn = FACETS.filter((one) => worn.includes(one) !== (one === each));
    const dressed = dress(outfitOf(id, worn), piece.id, texts.name);
    workshop.carry(sameWord(piece, dressed));
    piece = dressed;
    void look(each, `wear-${each}`);
    if (!playing) void workshop.play();
  }

  function show(there: "model" | "mine") {
    scene = there;
    piece = there === "mine" ? mine : exercise.model;
    draw(exercise.gesture);
    return workshop.play();
  }

  function begin() {
    scene = "mine";
    piece = mine;
    draw(exercise.gesture);
    void workshop.takeFocus();
  }

  function goBack() {
    scene = "habits";
    piece = dress(outfitOf(id, worn), piece.id, texts.name);
    draw(DRAWINGS[facet]);
    void workshop.takeFocus();
  }

  /** Its goals are met anew each time the learner comes back to their version. */
  async function learn() {
    if (learned) return;
    learned = true;
    findGenre(id);
    found = foundGenres();
    await tick();
    kept.scrollIntoView({ block: "nearest", behavior: glide() });
  }

  /** What is on the stage becomes a piece like any other. */
  function carryOn(what: Piece) {
    const copy = { ...what, id: newPieceId(), name: texts.name, updatedAt: Date.now() };
    if (keepPiece(copy)) navigate("compose", copy.id);
    else notice = composer.notices.room;
  }
</script>

<svelte:window bind:innerWidth />

<Workshop bind:this={workshop} bind:piece bind:gesture bind:resting bind:notice bind:playing bare alone={scene === "habits"} whole={scene === "habits" || exercise.gesture !== "journey"} locked={scene !== "mine"}>
  <svelte:fragment slot="top">
    <header>
      <p class="aside">{texts.when} · {texts.where}</p>
      <h1 tabindex="-1">{texts.name}</h1>
      <p>{scene === "habits" ? texts.about : texts.task}</p>
    </header>

    {#if scene === "habits"}
      <section class="field" data-testid="habits">
        <h2>{words.page.habits}</h2>
        <ul class="players habits">
          {#each FACETS as each}
            {@const on = worn.includes(each)}
            <li class:active={each === facet} class:resting={!on}>
              <button aria-pressed={each === facet} on:click={() => read(each)} id={`look-${each}`} data-testid={`look-${each}`}>
                <small>{words.page.facets[each]}</small>
                <strong>{texts.traits[each][0]}</strong>
              </button>
              <button class="switch" role="switch" aria-checked={on} aria-label={words.page.wear(words.page.facets[each])} on:click={() => wear(each)} id={`wear-${each}`} data-testid={`wear-${each}`}><i></i></button>
            </li>
          {/each}
        </ul>
        <!-- Below the list and not in it: a switch must still be under the finger that wants to press it again. -->
        <p class="trait" bind:this={trait}>{texts.traits[facet][1]}</p>
        <p class="aside" role="status">{worn.length > 0 ? words.page.ask(texts.the) : words.page.bare}</p>
      </section>
    {:else if scene === "mine" || !learned}
      <Goals goals={exercise.goals} texts={texts.goals} piece={mine} onMet={learn} />
    {/if}
  </svelte:fragment>

  <svelte:fragment slot="bottom">
    {#if scene === "habits"}
      <section class="field">
        <h2>{words.page.from}</h2>
        {#each PARENTS[id] as parent}
          <p><a href={`#/learn/${parent}`} style={`--water: ${waterOf(parent)}`}>{words.genres[parent].name}</a> {texts.from[parent]}</p>
        {:else}
          <p>{texts.source}</p>
        {/each}
      </section>
      {#if childrenOf(id).length > 0}
        <section class="field">
          <h2>{words.page.heirs}</h2>
          <p class="heirs">{#each childrenOf(id) as child}<a href={`#/learn/${child}`} style={`--water: ${waterOf(child)}`}>{words.genres[child].name}</a>{/each}</p>
        </section>
      {/if}
      <section class="field">
        <h2>{words.page.hear}</h2>
        <ul class="works">{#each texts.works as work}<li>{work}</li>{/each}</ul>
      </section>
      <section class="field">
        <h2>{words.page.games}</h2>
        <p>{texts.games}</p>
      </section>
      <button class="link" on:click={() => carryOn(piece)}>{words.mix.carry}</button>
      <div class="actions pinned">
        <button class="main" on:click={begin} data-testid="begin">{lessons.ready}</button>
      </div>
    {:else}
      {#if id === "swing" && scene === "mine"}<Lean {piece} edit={(changed, hand) => workshop.edit(changed, hand)} />{/if}
      <fieldset class="field">
        <legend>{lessons.stage}</legend>
        <div class="segments">
          <label><input class="visually-hidden" type="radio" name="scene" checked={scene === "model"} on:change={() => show("model")} />{words.page.model}</label>
          <label><input class="visually-hidden" type="radio" name="scene" checked={scene === "mine"} on:change={() => show("mine")} />{words.page.yours}</label>
        </div>
      </fieldset>
      {#if learned}
        <section class="kept" role="status" bind:this={kept} data-testid="learned">
          <h2>{lessons.keep}</h2>
          <p>{texts.keep}</p>
          <button class="link" on:click={() => carryOn(mine)}>{lessons.carry}</button>
        </section>
      {:else if scene === "mine" && mine !== exercise.start}
        <button class="link" on:click={() => workshop.edit(exercise.start)}>{lessons.again}</button>
      {/if}
      <button class="link" on:click={goBack}>{words.page.back}</button>
      {#if learned}
        <div class="actions pinned">
          <button class="main" on:click={() => navigate("learn", next ?? "genres")} data-testid="next">{next ? words.page.after(words.genres[next].name) : words.page.end}</button>
        </div>
      {/if}
    {/if}
  </svelte:fragment>

  <nav class="rail stops" slot="rail" aria-label={words.map.stops} bind:this={rail}>
    <a class="chart" href="#/learn/genres" data-testid="to-map">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c5 0 5 6.5 10 6.5h8M3 18.5c5 0 5-6.5 10-6.5" /></svg>
      <span>{words.page.map}</span>
    </a>
    {#each GENRES as each}
      {@const { name } = words.genres[each]}
      <a href={`#/learn/${each}`} aria-current={each === id ? "step" : undefined} aria-label={`${name}${found.has(each) ? `, ${words.map.found}` : ""}`} title={name} style={`--water: ${waterOf(each)}`} data-testid={`stop-${each}`}>
        <i class:found={found.has(each)}></i>{#if each === id}<span>{name}</span>{/if}
      </a>
    {/each}
  </nav>
</Workshop>
