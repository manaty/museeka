<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { dress, GENRES, openingOf, outfitOf, PLAINLY, type GenreId } from "../../compose/genres";
  import { perform, secondsOf } from "../../compose/perform";
  import type { Piece } from "../../compose/piece";
  import { Parade } from "../../compose/sound/parade";
  import { Player, type Programme } from "../../compose/sound/player";
  import { t } from "../../ui/i18n";
  import { STAR } from "../compose/drawing";
  import Rosette from "../compose/Rosette.svelte";
  import { words as composer } from "../compose/words";
  import { foundGenres } from "../learn/progress";
  import Glints from "./Glints.svelte";
  import Light from "./Light.svelte";
  import { quizOf, type Round } from "./quiz";
  import { ABOVE, firefly, riverIn, waterOf } from "./river";
  import Waters from "./Waters.svelte";
  import { words } from "./words";
  import "../kit.css";
  import "../compose/compose.css";
  import "./genres.css";

  const found = foundGenres();
  /** The tune as everyone knows it, then what each genre makes of it. */
  const voyage: Array<{ id: GenreId | null; piece: Piece }> = [
    { id: null, piece: openingOf(dress(PLAINLY, "tune")) },
    ...GENRES.map((id) => ({ id, piece: openingOf(dress(outfitOf(id), `genre_${id}`)) }))
  ];
  const minutes = Math.round(voyage.reduce((sum, { piece }) => sum + secondsOf(piece), 0) / 60);
  /** What each stop plays, worked out the first time it is asked for. Kept apart from the voyage: a change there would redraw every stop. */
  const programmes = new Map<number, Programme>();
  function programmeOf(index: number): Programme {
    const { piece } = voyage[index];
    if (!programmes.has(index)) programmes.set(index, { piece, performance: perform(piece) });
    return programmes.get(index)!;
  }

  let width = 0;
  let height = 0;
  let map: HTMLElement;
  let frame = 0;
  let notice = "";
  /** The stop someone points at: its waters stand out. */
  let pointed: GenreId | null = null;

  /** Going down the river, one stop after the other. */
  let descent: Parade | null = null;
  let stop = 0;
  /** Whether the stop asked for is still calling its instruments. */
  let tuning = false;
  /** The listening game, round after round, then the score. */
  let rounds: Round[] | null = null;
  let round = 0;
  let tried: GenreId[] = [];
  let missed: GenreId[] = [];
  /** The stop that plays, and how far it is, from 0 to 1. */
  let now: { index: number; turn: number } | null = null;

  const player = new Player(() => programmeOf(indexOf(rounds![round].answer)));
  const indexOf = (id: GenreId) => voyage.findIndex((each) => each.id === id);

  $: river = riverIn(width, height);
  $: asked = rounds?.[round] ?? null;
  $: solved = asked !== null && tried.includes(asked.answer);
  $: here = descent ? stop : solved ? indexOf(asked!.answer) : null;
  $: near = here !== null ? voyage[here].id : pointed;
  $: streams = river.streams.map((stream) => ({ ...stream, near: near !== null && (stream.from === near || stream.to === near) }));
  $: spotOf = (index: number) => (voyage[index].id ? river.stops[voyage[index].id!] : river.start);
  $: glow = now && (descent || solved) ? firefly(spotOf(now.index), descent && now.index + 1 < voyage.length ? spotOf(now.index + 1) : null, river.radius, now.turn) : null;
  $: void follow(here);

  onMount(() => (frame = requestAnimationFrame(loop)));
  onDestroy(() => {
    cancelAnimationFrame(frame);
    descent?.stop();
    player.stop();
  });

  function loop() {
    frame = requestAnimationFrame(loop);
    const at = descent ? descent.position() : asked && player.playing ? { index: indexOf(asked.answer), step: player.position() ?? 0 } : null;
    now = at && { index: at.index, turn: at.step / programmeOf(at.index).performance.length };
    if (descent && now && !tuning) stop = now.index;
  }

  /** The map turns to what is heard. */
  async function follow(index: number | null) {
    if (index === null) return;
    await tick();
    map?.querySelector(`[data-stop="${index}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }

  function noSound(error: unknown) {
    console.error(error);
    notice = composer.notices.sound;
  }

  // ─── The descent ───────────────────────────────────────────────────────

  function descend(from: number) {
    leave();
    descent = new Parade(voyage.map((_, index) => programmeOf(index)), (error) => {
      descent = null;
      if (error) noSound(error);
    });
    return go(from);
  }

  async function go(index: number) {
    const parade = descent!;
    stop = index;
    tuning = true;
    await parade.play(index).catch((error: unknown) => {
      if (descent === parade) descent = null;
      noSound(error);
    });
    if (stop === index) tuning = false;
  }

  // ─── The game ──────────────────────────────────────────────────────────

  function play() {
    leave();
    rounds = quizOf(Date.now());
    missed = [];
    return ask(0);
  }

  async function ask(index: number) {
    player.stop();
    round = index;
    tried = [];
    if (rounds![index]) await tick().then(() => player.play()).catch(noSound);
  }

  function answer(id: GenreId) {
    if (!asked || solved || tried.includes(id)) return;
    tried = [...tried, id];
    if (id !== asked.answer && !missed.includes(asked.answer)) missed = [...missed, asked.answer];
  }

  function toggle() {
    if (player.wanted) player.stop();
    else void player.play().catch(noSound);
  }

  function leave() {
    notice = "";
    descent?.stop();
    player.stop();
    descent = rounds = null;
    pointed = null;
  }
</script>

<div class="kit genres" data-testid="genres">
  <header>
    {#if descent}
      {@const { id } = voyage[stop]}
      <div role="status">
        <p class="aside">{id ? `${words.genres[id].when} · ${words.genres[id].where}` : words.map.tune.when}</p>
        <h1>{id ? words.genres[id].name : words.map.tune.name}</h1>
        <p>{id ? words.map.know(words.genres[id].tell) : words.map.tune.about}</p>
      </div>
      <div class="choices">
        <button class="round" on:click={() => go(stop - 1)} disabled={stop === 0} aria-label={words.map.back} title={words.map.back}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5.5v13L8 12ZM6.5 5.5v13" /></svg>
        </button>
        <button class="main" on:click={leave} data-testid="stop">{words.map.stop}</button>
        <button class="round" on:click={() => go(stop + 1)} disabled={stop === voyage.length - 1} aria-label={words.map.skip} title={words.map.skip} data-testid="skip">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.5v13l9-6.5ZM17.5 5.5v13" /></svg>
        </button>
      </div>
    {:else if rounds}
      <div>
        {#if asked}
          <p class="aside">{words.game.turn(round + 1, rounds.length)}</p>
          <h1>{words.game.open}</h1>
          <p role="status">
            {#if solved}{words.game.right(words.genres[asked.answer].the, words.genres[asked.answer].tell)}
            {:else if tried.length > 0}{words.game.wrong(words.genres[tried[tried.length - 1]].the, words.genres[tried[tried.length - 1]].tell)}
            {:else}{words.game.ask}{/if}
          </p>
        {:else}
          <div role="status">
            <h1>{words.game.score(rounds.length - missed.length, rounds.length)}</h1>
            {#if missed.length > 0}
              <p>{words.game.missed} {#each missed as id, index}{index > 0 ? ", " : ""}<a href={`#/learn/${id}`}>{words.genres[id].name}</a>{/each}</p>
            {/if}
          </div>
        {/if}
      </div>
      {#if asked}
        <div class="answers">
          {#each asked.choices as id (id)}
            <button on:click={() => answer(id)} disabled={tried.includes(id) || solved} class:right={solved && id === asked.answer} style={`--water: ${waterOf(id)}`} data-testid={`answer-${id}`}>{words.genres[id].name}</button>
          {/each}
        </div>
      {/if}
      <div class="choices">
        {#if asked}
          <button class="round solid" on:click={toggle} aria-label={player.wanted ? t("pause") : t("play")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={now ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
          </button>
          {#if solved}<button class="main" on:click={() => ask(round + 1)} data-testid="next">{round + 1 < rounds.length ? words.game.next : words.game.end}</button>{/if}
        {:else}
          <button class="main" on:click={play}>{words.game.again}</button>
        {/if}
        <button class="link" on:click={leave}>{words.game.leave}</button>
      </div>
    {:else}
      <div>
        <p><a href="#/learn">← {words.map.lessons}</a></p>
        <h1>{words.map.title}</h1>
        <p>{words.map.hint}</p>
        {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
      </div>
      <div class="choices">
        <button class="main" on:click={() => descend(0)} data-testid="descend">{words.map.descend} <small>{words.map.minutes(minutes)}</small></button>
        <button on:click={play} data-testid="quiz">{words.game.door}</button>
        <a class="button" href="#/learn/mix" data-testid="to-mix">{words.mix.open}</a>
      </div>
    {/if}
  </header>

  <div class="scroller" bind:this={map}>
    <div class="map" bind:clientWidth={width} bind:clientHeight={height} style={`--radius: ${river.radius}px`}>
      {#if width && height}
        <Waters {streams} {width} {height} narrowed={near !== null || asked !== null} />
        <Glints {streams} narrowed={near !== null || descent !== null || asked !== null} />
        <ol aria-label={words.map.stops}>
          {#each voyage as { id, piece }, index (id)}
            {@const { x, y } = spotOf(index)}
            {@const turn = now && index === here && now.index === index ? now.turn : null}
            {#if id}
              <li
                style={`left: ${x}px; top: ${y}px; --water: ${waterOf(id)}`}
                class:above={ABOVE.includes(id)}
                class:here={index === here}
                class:choice={asked?.choices.includes(id)}
                class:dimmed={asked && (!asked.choices.includes(id) || (tried.includes(id) && id !== asked.answer))}
                data-stop={index}
              >
                <a
                  href={`#/learn/${id}`}
                  on:click={(event) => asked && (event.preventDefault(), asked.choices.includes(id) && answer(id))}
                  on:mouseenter={() => (pointed = id)}
                  on:mouseleave={() => (pointed = null)}
                  on:focus={() => (pointed = id)}
                  on:blur={() => (pointed = null)}
                  tabindex={asked ? -1 : 0}
                  data-testid={`to-${id}`}
                >
                  <i class="disc"><Rosette {piece} {turn} /></i>
                  {#if found.has(id)}<svg class="found" viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>{/if}
                  <strong>{words.genres[id].name}</strong>
                  <span>{words.map.springs[id] ?? words.genres[id].when}</span>
                  {#if found.has(id)}<span class="visually-hidden">, {words.map.found}</span>{/if}
                </a>
              </li>
            {:else}
              <li class="tune" class:here={index === here} class:dimmed={asked} style={`left: ${x}px; top: ${y}px`} data-stop={index}>
                <button on:click={() => descend(0)} tabindex={asked ? -1 : 0} disabled={asked !== null}>
                  <i class="disc"><Rosette {piece} {turn} /></i>
                  <strong>{words.map.tune.name}</strong>
                </button>
              </li>
            {/if}
          {/each}
        </ol>
        {#if glow}<Light x={glow.x} y={glow.y} />{/if}
      {/if}
    </div>
  </div>
  <p class="aside others">{words.map.others}</p>
</div>
