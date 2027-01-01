<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { dress, FACETS, GENRES, sameWord, type FacetId, type GenreId, type Outfit } from "../../compose/genres";
  import { perform } from "../../compose/perform";
  import { newPieceId } from "../../compose/piece";
  import { Player } from "../../compose/sound/player";
  import { t } from "../../ui/i18n";
  import { polar, type Point } from "../compose/drawing";
  import Firefly from "../compose/Firefly.svelte";
  import { patience } from "../compose/listening";
  import { keepPiece } from "../compose/pieces";
  import Rosette from "../compose/Rosette.svelte";
  import { words as composer } from "../compose/words";
  import { navigate } from "../router";
  import Glints from "./Glints.svelte";
  import { canal, waterOf } from "./river";
  import { words } from "./words";
  import "../kit.css";
  import "../compose/compose.css";
  import "./genres.css";

  /** Some mixes to begin with. */
  const IDEAS: Record<keyof typeof words.mix.idea, Outfit> = {
    kingston: { beat: "reggae", chords: "blues", phrase: "blues", band: "reggae" },
    crypt: { beat: "house", chords: "house", phrase: "chant", band: "chant" },
    beach: { beat: "bossa", chords: "baroque", phrase: "baroque", band: "bossa" },
    ball: { beat: "waltz", chords: "waltz", phrase: "waltz", band: "chiptune" }
  };
  const ideas = Object.keys(IDEAS) as Array<keyof typeof IDEAS>;
  /** The rows of the table: the tune as it is, then every genre. */
  const ROWS: Array<GenreId | null> = [null, ...GENRES];

  let outfit = IDEAS.kingston;
  let piece = dress(outfit, "mix");
  let programme = { piece, performance: perform(piece) };
  let notice = "";
  /** Whether music was asked for, and whether its instruments are long to come. */
  let wanted = false;
  let late = false;
  const isLate = patience();
  /** Where the music is, from 0 to 1. */
  let turn: number | null = null;
  let frame = 0;
  let innerWidth = 0;
  let innerHeight = 0;
  /** The width of the table, the height of the page and that of its title. */
  let width = 0;
  let high = 0;
  let above = 0;

  const player = new Player(() => programme);
  const colorOf = (id: GenreId | null) => (id ? waterOf(id) : "#ffe9c4");
  const nameOf = (id: GenreId | null) => (id ? words.genres[id].name : words.map.tune.name);

  $: idea = ideas.find((id) => FACETS.every((facet) => IDEAS[id][facet] === outfit[facet]));
  $: lent = [...new Set(FACETS.flatMap((facet) => outfit[facet] ?? []))];
  $: name = idea ? words.mix.idea[idea] : lent.map(nameOf).join(" × ") || nameOf(null);

  /**
   * On a small screen, the music goes to the foot of the page, then the words of the table leave it. The window decides,
   * not the table: the table follows from this choice, and would send it back and forth.
   */
  $: small = innerWidth < 1100 || innerHeight < 600;
  $: wordless = innerWidth < 800;
  /** The same measures lay out the table and the water that runs through it. */
  $: [side, gap, row, head, rosette] = small ? [104, 18, 44, 40, 0] : innerWidth < 1260 ? [118, 30, 37, 34, 180] : [124, 40, 37, 34, 200];
  $: cell = (width - side - rosette) / 4 - gap * (small ? 1 : 1.25);
  $: bank = (index: number) => side + gap + index * (cell + gap);
  $: level = (facet: FacetId) => head + (ROWS.indexOf(outfit[facet]) + 0.5) * row;
  /** The music they make together is in the middle, or higher on a low screen: its button, under a long name, must be in sight. */
  $: middle = Math.min(head + (ROWS.length * row) / 2, Math.max(rosette / 2, high - above - rosette / 2 - 200));
  /** From one chosen habit to the next, then to the music they make together. */
  $: canals = FACETS.flatMap((facet, index) => {
    const next = FACETS[index + 1];
    if (!next && small) return [];
    const from: Point = { x: bank(index) + cell, y: level(facet) };
    const to: Point = { x: bank(index + 1), y: next ? level(next) : middle };
    return [{ path: canal(from, to), ends: [from, to] as [Point, Point], colors: [colorOf(outfit[facet]), next ? colorOf(outfit[next]) : "#ffd98a"] }];
  });

  onMount(() => (frame = requestAnimationFrame(loop)));
  onDestroy(() => {
    cancelAnimationFrame(frame);
    player.stop();
  });

  function loop(time: number) {
    frame = requestAnimationFrame(loop);
    const step = player.position();
    wanted = player.wanted;
    late = isLate(wanted && !player.playing, time);
    turn = step === null ? null : step / programme.performance.length;
  }

  function noSound(error: unknown) {
    console.error(error);
    notice = composer.notices.sound;
  }

  /** Changes clothes without losing a word of the tune. */
  function wear(next: Outfit) {
    const dressed = dress(next, "mix");
    player.carry(sameWord(piece, dressed));
    outfit = next;
    piece = dressed;
    programme = { piece, performance: perform(piece) };
    notice = "";
    void (player.wanted ? player.refresh() : player.play()).catch(noSound);
  }

  const all = (id: GenreId | null): Outfit => ({ beat: id, chords: id, phrase: id, band: id });
  const any = () => GENRES[Math.floor(Math.random() * GENRES.length)];

  function toggle() {
    if (player.wanted) player.stop();
    else void player.play().catch(noSound);
  }

  function carry() {
    const copy = { ...piece, id: newPieceId(), name, updatedAt: Date.now() };
    if (keepPiece(copy)) navigate("compose", copy.id);
    else notice = composer.notices.room;
  }
</script>

<svelte:window bind:innerWidth bind:innerHeight on:pagehide={() => player.stop()} />

<div class="kit genres mixer" class:small class:wordless bind:clientHeight={high} data-testid="mixer">
  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
  <header bind:clientHeight={above}>
    <div>
      <p><a href="#/learn/genres">← {words.page.map}</a></p>
      <h1>{words.mix.title}</h1>
      <p>{words.mix.hint}</p>
    </div>
    <div class="ideas">
      <h2>{words.mix.ideas}</h2>
      <div>
        {#each ideas as id}
          <button aria-pressed={id === idea} on:click={() => wear(IDEAS[id])} data-testid={`idea-${id}`}>{words.mix.idea[id]}</button>
        {/each}
        <button on:click={() => wear({ beat: any(), chords: any(), phrase: any(), band: any() })} data-testid="surprise">{words.mix.surprise}</button>
      </div>
    </div>
  </header>

  <div class="table" bind:clientWidth={width} style={`--side: ${side}px; --gap: ${gap}px; --row: ${row}px; --head: ${head}px; --rosette: ${rosette}px`}>
    <svg class="waters" aria-hidden="true">
      <defs>
        {#each canals as { ends: [from, to], colors }, index}
          <linearGradient id={`canal-${index}`} gradientUnits="userSpaceOnUse" x1={from.x} y1={from.y} x2={to.x} y2={to.y}>
            {#each colors as color, index}<stop offset={index} stop-color={color} />{/each}
          </linearGradient>
        {/each}
      </defs>
      {#each canals as { path }, index}<path class="stream" d={path} stroke={`url(#canal-${index})`} />{/each}
    </svg>
    <Glints streams={canals} />

    <div class="column names">
      {#each ROWS as id}
        <button on:click={() => wear(all(id))} title={words.mix.all(nameOf(id))} aria-label={words.mix.all(nameOf(id))} data-testid={`all-${id ?? "plain"}`}>{nameOf(id)}</button>
      {/each}
    </div>
    {#each FACETS as facet}
      <div class="column" role="radiogroup" aria-labelledby={`facet-${facet}`}>
        <strong id={`facet-${facet}`}>{words.mix.columns[facet]}</strong>
        {#each ROWS as id}
          <label style={`--water: ${colorOf(id)}`}>
            <input class="visually-hidden" type="radio" name={facet} checked={outfit[facet] === id} on:change={() => wear({ ...outfit, [facet]: id })} aria-label={words.mix.choose(nameOf(id), id ? words.genres[id].traits[facet][0] : words.mix.plain[facet])} data-testid={`${facet}-${id ?? "plain"}`} />
            <i></i><span>{id ? words.genres[id].traits[facet][0] : words.mix.plain[facet]}</span>
          </label>
        {/each}
      </div>
    {/each}

    <section class="result" style={small ? "" : `top: ${middle - rosette / 2}px`}>
      <i class="disc"><Rosette {piece} {turn}>{#if turn !== null}{@const { x, y } = polar(97, turn)}<Firefly {x} {y} size={6} />{/if}</Rosette></i>
      <h2 role="status" data-testid="mix-name">{name}</h2>
      <button class="round solid" class:tuning={late} on:click={toggle} aria-label={wanted ? t("pause") : t("play")} data-testid="play">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={wanted ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
      </button>
      <p class="aside" role="status">{late ? composer.tuning : ""}</p>
      {#if !late}<button class="link" on:click={carry} data-testid="carry">{words.mix.carry}</button>{/if}
    </section>
  </div>
</div>
