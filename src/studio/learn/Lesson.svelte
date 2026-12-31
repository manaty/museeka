<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { lessonOf, LESSONS, phraseOf, type LessonId } from "../../compose/lessons";
  import { rehearse } from "../../compose/perform";
  import { newPieceId, type Piece } from "../../compose/piece";
  import { playOnce } from "../../compose/sound/player";
  import { STAR } from "../compose/drawing";
  import type { Instrument } from "../compose/listening";
  import { keepPiece } from "../compose/pieces";
  import { words as composer } from "../compose/words";
  import Workshop from "../compose/Workshop.svelte";
  import { navigate } from "../router";
  import { colorOf, lightLesson, litLessons } from "./progress";
  import { words } from "./words";
  import "./learn.css";

  export let id: LessonId;

  /** Milliseconds the goals must stay met: a hand that is still moving has not chosen yet. */
  const SETTLE = 700;

  const texts = words.lessons[id];
  const lesson = lessonOf(id);
  const index = LESSONS.indexOf(id);
  const next = LESSONS[index + 1];

  /** What is on the stage: a version to listen to, the learner's own, or a tune everyone knows. */
  type Scene = number | "mine" | "famous";

  let workshop: Workshop;
  let playing = false;
  let kept: HTMLElement;
  let scene: Scene = 0;
  let mine = lesson.start;
  let piece = lesson.versions[0];
  /** The instruments of the wheel that rest, so that the others are heard better. */
  let resting: Instrument[] = [];
  /** Listening comes first, then the learner takes the piece in hand. */
  let begun = false;
  let learned = false;
  let lit = litLessons();
  let notice = "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hush = () => {};

  $: if (scene === "mine") mine = piece;
  $: marks = Object.entries(lesson.goals).map(([goal, met]) => ({ goal, ok: met(mine) }));
  $: settle(begun && !learned && marks.every(({ ok }) => ok), mine);

  onDestroy(() => {
    clearTimeout(timer);
    hush();
  });

  function show(next: Scene) {
    // Two versions are compared on the spot. A tune everyone knows is heard from its first note, with all its instruments.
    const restart = next === "famous" || scene === "famous";
    if (next === "famous") resting = [];
    scene = next;
    piece = next === "mine" ? mine : next === "famous" ? lesson.famous : lesson.versions[next];
    return restart ? workshop.replay() : workshop.play();
  }

  function begin() {
    begun = true;
    scene = "mine";
    piece = mine;
    void workshop.takeFocus();
  }

  function restart() {
    workshop.edit(lesson.start);
  }

  function settle(ready: boolean, _mine: Piece) {
    clearTimeout(timer);
    if (ready) timer = setTimeout(learn, SETTLE);
  }

  async function learn() {
    learned = true;
    lightLesson(id);
    lit = litLessons();
    // The note this lesson lights, as it will sound in the phrase.
    const phrase = phraseOf(new Set([id]), "phrase", "");
    const note = rehearse(phrase, 0).sounds.find(({ part }) => part === "melody")!;
    const { stop, done } = playOnce({ piece: phrase, performance: { sounds: [{ ...note, at: 0, length: 12 }], length: 12 } });
    hush = stop;
    done.catch(console.error); // the star says enough
    await tick();
    kept.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /** The learner's version becomes a piece like any other. */
  function carryOn() {
    const copy = { ...mine, id: newPieceId(), name: texts.title, updatedAt: Date.now() };
    if (keepPiece(copy)) navigate("compose", copy.id);
    else notice = composer.notices.room;
  }
</script>

<Workshop bind:this={workshop} bind:piece bind:resting bind:notice bind:playing gesture={lesson.gesture} bare locked={scene !== "mine"}>
  <svelte:fragment slot="top">
    <header>
      <p class="aside">{words.lesson(index + 1)}</p>
      <h1 tabindex="-1">{texts.title}</h1>
      <p>{begun ? texts.task : texts.about}</p>
    </header>

    {#if !begun}
      <section class="field">
        <h2>{words.listen}</h2>
        <div class="versions">
          {#each texts.versions as version, index}
            <button aria-pressed={scene === index} on:click={() => show(index)} data-testid={`version-${index + 1}`}><i>{index + 1}</i>{version}</button>
          {/each}
        </div>
        <p class="aside">{texts.ask}</p>
      </section>
    {:else}
      <ul class="goals" data-testid="goals">
        {#each marks as { goal, ok } (goal)}
          <li class:ok>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
            {texts.goals[goal]}
          </li>
        {/each}
      </ul>
    {/if}
  </svelte:fragment>

  <svelte:fragment slot="bottom">
    {#if begun}
      <fieldset class="field">
        <legend>{words.stage}</legend>
        <div class="segments">
          {#each texts.versions as version, index}
            <label title={version}><input class="visually-hidden" type="radio" name="scene" checked={scene === index} on:change={() => show(index)} aria-label={`${words.version(index + 1)}, ${version}`} />{index + 1}</label>
          {/each}
          <label><input class="visually-hidden" type="radio" name="scene" checked={scene === "mine"} on:change={() => show("mine")} />{words.yours}</label>
        </div>
      </fieldset>
    {/if}

    {#if learned}
      <section class="kept" role="status" bind:this={kept} data-testid="learned">
        <h2>{words.keep}</h2>
        <p>{texts.keep}</p>
        <button class="famous" aria-pressed={scene === "famous" && playing} on:click={() => (scene === "famous" && playing ? workshop.quiet() : show("famous"))} data-testid="famous">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={scene === "famous" && playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
          <span><strong>{texts.famous.title}</strong><small>{texts.famous.by}</small></span>
        </button>
        <p class="aside">{texts.famous.about}</p>
        <button class="link" on:click={carryOn}>{words.carry}</button>
      </section>
    {:else if scene === "mine" && mine !== lesson.start}
      <button class="link" on:click={restart}>{words.again}</button>
    {/if}
    {#if !begun || learned}
      <div class="actions pinned">
        {#if !begun}
          <button class="main" on:click={begin} data-testid="begin">{words.ready}</button>
        {:else}
          <button class="main" on:click={() => navigate("learn", next)} data-testid="next">{next ? words.next(words.lessons[next].name) : words.last}</button>
        {/if}
      </div>
    {/if}
  </svelte:fragment>

  <nav class="rail" slot="rail" aria-label={words.path}>
    {#each LESSONS as each, index}
      <a href={`#/learn/${each}`} aria-current={each === id ? "step" : undefined} aria-label={`${index + 1}. ${words.lessons[each].name}${lit.has(each) ? `, ${words.lit}` : ""}`} data-testid={`lesson-${each}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true" class:lit={lit.has(each)} style={`--hue-color: ${colorOf(each)}`}><path d={STAR} /></svg>
        <span>{words.lessons[each].name}</span>
      </a>
    {/each}
  </nav>
</Workshop>
