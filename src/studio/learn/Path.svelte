<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { LESSONS, PHRASE, phraseOf } from "../../compose/lessons";
  import { rehearse } from "../../compose/perform";
  import { cellSize, newPieceId } from "../../compose/piece";
  import { Player } from "../../compose/sound/player";
  import { createSeededRandom } from "../../generation/random";
  import { t } from "../../ui/i18n";
  import { mix, rays, smooth } from "../compose/drawing";
  import Firefly from "../compose/Firefly.svelte";
  import { keepPiece } from "../compose/pieces";
  import { words as composer } from "../compose/words";
  import Door from "../genres/Door.svelte";
  import { navigate } from "../router";
  import { colorOf, litLessons } from "./progress";
  import { words } from "./words";
  import "../kit.css";
  import "./learn.css";

  const random = createSeededRandom(8);
  const dust = Array.from({ length: 160 }, () => ({ x: random(), y: random(), size: 0.4 + random() * 1.1 }));
  const TOP = Math.max(...Object.values(PHRASE));

  const lit = litLessons();
  const phrase = phraseOf(lit, "phrase", words.phraseName);
  const performance = rehearse(phrase, 0);
  const player = new Player(() => ({ piece: phrase, performance }));
  const next = LESSONS.find((id) => !lit.has(id));

  let innerWidth = 0;
  let width = 0;
  let height = 0;
  let playing = false;
  let at: number | null = null;
  let frame = 0;
  let notice = "";

  /** The same limit as in the styles. */
  $: small = innerWidth <= 700;
  /** The eight notes of the phrase, from left to right, or from top to bottom on a narrow screen. */
  $: spots = LESSONS.map((id, index) => {
    const [turn, rise] = [index / (LESSONS.length - 1), PHRASE[id] / TOP];
    return small ? { x: mix(38, 128, rise), y: mix(44, height - 44, turn) } : { x: mix(150, width - 150, turn), y: mix(height - 130, 170, rise) };
  });

  $: local = at === null ? null : (at % cellSize(phrase, phrase.sections[0])) / 4;
  /** The firefly glides from one star to the next, and back to the first through the dark. */
  $: firefly = () => {
    if (local === null) return null;
    const [from, to] = [spots[Math.floor(local)], spots[Math.floor(local) + 1] ?? spots[Math.floor(local)]];
    const share = Math.max(0, ((local % 1) - 0.5) / 0.5);
    const ease = share * share * (3 - 2 * share);
    return { x: mix(from.x, to.x, ease), y: mix(from.y, to.y, ease) };
  };
  $: glow = firefly();

  onMount(() => (frame = requestAnimationFrame(loop)));
  onDestroy(() => {
    cancelAnimationFrame(frame);
    player.stop();
  });

  function loop() {
    frame = requestAnimationFrame(loop);
    playing = player.playing;
    at = player.position();
  }

  async function toggle() {
    notice = "";
    if (player.wanted) return player.stop();
    await player.play().catch((error: unknown) => {
      console.error(error);
      notice = composer.notices.sound;
    });
  }

  async function make() {
    const piece = phraseOf(lit, newPieceId(), words.phraseName);
    if (!keepPiece(piece)) return void (notice = composer.notices.room);
    await tick();
    navigate("compose", piece.id);
  }
</script>

<svelte:window bind:innerWidth on:pagehide={() => player.stop()} />

<div class="kit trail" data-testid="lessons">
  <header>
    <h1>{words.title}</h1>
    <p>{next ? words.hint : words.whole}</p>
    {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
    <div class="choices">
      {#if next}
        <a class="main" href={`#/learn/${next}`} data-testid="carry-on">{lit.size > 0 ? words.carryOn(words.lessons[next].name.toLowerCase()) : words.begin}</a>
      {:else}
        <button class="main" on:click={make} data-testid="make-piece">{words.make}</button>
      {/if}
      {#if lit.size > 0}
        <button on:click={toggle} data-testid="hear-phrase">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
          {playing ? t("pause") : words.hear}
        </button>
      {/if}
    </div>
  </header>

  <Door />

  <div class="way" bind:clientWidth={width} bind:clientHeight={height}>
    {#if width && height}
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {#each dust as { x, y, size }}<circle class="dust" cx={x * width} cy={y * height} r={size} />{/each}
        <path class="thread" d={smooth(spots)} />
        {#if glow}<Firefly x={glow.x} y={glow.y} size={7} />{/if}
      </svg>
      <ol aria-label={words.path}>
        {#each LESSONS as id, index}
          {@const { x, y } = spots[index]}
          {@const { name, title } = words.lessons[id]}
          <li style={`left: ${x}px; top: ${y}px; --hue-color: ${colorOf(id)}`} class:above={!small && PHRASE[id] > PHRASE[LESSONS[index - 1] ?? LESSONS[1]]}>
            <a href={`#/learn/${id}`} class:lit={lit.has(id)} class:next={id === next} data-testid={`to-${id}`}>
              <svg viewBox="-24 -24 48 48" aria-hidden="true">
                <circle class="ring" r="13" />
                {#if lit.has(id)}<path d={rays(local !== null && Math.floor(local) === index ? 23 : 18)} /><circle r="6" />{/if}
              </svg>
              <strong>{index + 1}. {name}</strong>
              <span>{title}</span>
              {#if lit.has(id)}<span class="visually-hidden">, {words.lit}</span>{/if}
            </a>
          </li>
        {/each}
      </ol>
    {/if}
  </div>
</div>
