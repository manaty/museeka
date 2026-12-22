<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { GESTURES, remarksOn, type Gesture } from "../../compose/advice";
  import { canSurprise, surprise } from "../../compose/inspire";
  import { cueOf, type CueId } from "../../compose/game";
  import type { Sound } from "../../compose/perform";
  import type { Piece } from "../../compose/piece";
  import { startPiece, type SceneId } from "../../compose/scenes";
  import { Player, playOnce } from "../../compose/sound/player";
  import { t } from "../../ui/i18n";
  import { programmeFor, isWhole, sameMoment } from "../compose/listening";
  import { findPiece, keepPiece } from "../compose/pieces";
  import Start from "../compose/Start.svelte";
  import Tool from "../compose/Tool.svelte";
  import { words } from "../compose/words";
  import "../kit.css";
  import "../maker.css";
  import "../compose/compose.css";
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

  let piece: Piece | null = null;
  let gesture: Gesture = "light";
  /** The section being written. */
  let section = 0;
  /** The appearance of the theme being written apart from the others. */
  let cell: number | null = null;
  /** Layers heard when a game chooses them, null when the tide does. */
  let intensity: number | null = null;
  let past: Piece[] = [];
  let future: Piece[] = [];
  let hand: object | undefined;
  let notice = "";

  let playing = false;
  let tuning = false;
  /** The step being heard, null in silence. */
  let at: number | null = null;
  /** The signal being heard, if any, and how to silence it. */
  let cue: CueId | null = null;
  let hushCue = () => {};
  let frame = 0;
  let keepTimer: ReturnType<typeof setTimeout> | undefined;

  const player = new Player(() => programme!);

  $: programme = piece ? programmeFor(piece, gesture, section, intensity) : null;
  $: if (programme) void player.refresh().catch(noSound);
  $: remarks = piece ? remarksOn(gesture, piece, section) : [];
  $: next = GESTURES[GESTURES.indexOf(gesture) + 1];

  onMount(() => {
    openAddress();
    frame = requestAnimationFrame(loop);
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    hushCue();
    player.stop();
    keepNow();
  });

  function loop() {
    frame = requestAnimationFrame(loop);
    playing = player.playing;
    at = player.position();
  }

  // ─── Opening ───────────────────────────────────────────────────────────

  /** The address names the piece on the table, so that the browser's arrows go from one to the other. */
  function openAddress() {
    const id = readSubject();
    if (readRoute() !== "compose" || (piece && id === piece.id)) return;
    put(id ? findPiece(id) : null);
    if (id && !piece) notice = words.notices.gone;
  }

  function put(next: Piece | null) {
    player.stop();
    keepNow();
    piece = next;
    gesture = "light";
    section = 0;
    cell = null;
    intensity = null;
    past = future = [];
    notice = "";
  }

  function begin(scene: SceneId) {
    put(startPiece(scene, scene === "blank" ? "" : words.scenes[scene][0]));
    keepNow();
    navigate("compose", piece!.id);
    void play();
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  async function play(from = 0) {
    hushCue();
    notice = "";
    tuning = true;
    await tick(); // the player reads what the page has just put on the table
    await player.play(from).catch(noSound);
    tuning = false;
  }

  function togglePlay() {
    if (playing || tuning) player.stop();
    else void play();
  }

  /** What a gesture has just changed, for those who write in silence. */
  function taste(sounds: Sound[]) {
    if (!player.playing && !tuning) void player.taste(sounds).catch(noSound);
  }

  /** Tries how the game will use the music. */
  function setIntensity(level: number | null) {
    intensity = level;
    if (level !== null && !playing && !tuning) void play();
  }

  async function playCue(id: CueId) {
    player.stop();
    hushCue();
    if (!piece || cue === id) return void (cue = null);
    const { stop, done } = playOnce(cueOf(piece, id));
    hushCue = stop;
    cue = id;
    await done.catch(noSound);
    if (hushCue === stop) cue = null;
  }

  function noSound(error: unknown) {
    console.error(error);
    notice = words.notices.sound;
  }

  function seek(step: number) {
    if (playing) player.seek(step);
    else void play(step);
  }

  function go(to: Gesture) {
    if (piece && at !== null) player.seek(sameMoment(piece, at, section, [gesture, to]));
    gesture = to;
    intensity = null;
  }

  function write(index: number) {
    section = index;
    cell = null;
  }

  function writeCell(index: number | null) {
    cell = index;
    if (index !== null) go("theme");
  }

  // ─── Writing ───────────────────────────────────────────────────────────

  /** Changes the piece. All the moves of one drag count as a single change. */
  function edit(next: Piece, drag?: object) {
    if (!piece) return;
    if (!drag || drag !== hand) {
      past = [...past.slice(-99), piece];
      future = [];
    }
    hand = drag;
    show(next);
  }

  function show(next: Piece) {
    piece = { ...next, updatedAt: Date.now() };
    section = Math.min(section, next.sections.length - 1);
    clearTimeout(keepTimer);
    keepTimer = setTimeout(keepNow, 500);
  }

  function undo() {
    const before = past.at(-1);
    if (!piece || !before) return;
    past = past.slice(0, -1);
    future = [piece, ...future];
    hand = undefined;
    show(before);
  }

  function redo() {
    const after = future[0];
    if (!piece || !after) return;
    future = future.slice(1);
    past = [...past, piece];
    hand = undefined;
    show(after);
  }

  function keepNow() {
    clearTimeout(keepTimer);
    if (piece && !keepPiece(piece)) notice = words.notices.room;
  }

  function onKeydown(event: KeyboardEvent) {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!piece || target?.closest("input:not([type=range], [type=radio], [type=checkbox]), select")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    } else if (key === " " && !event.ctrlKey && !event.metaKey && !event.altKey && !event.defaultPrevented && !target?.closest("button, a, label, summary")) {
      event.preventDefault();
      togglePlay();
    }
  }
</script>

<svelte:window on:hashchange={openAddress} on:keydown={onKeydown} on:pagehide={keepNow} />

{#if !piece}
  <Start {notice} onScene={begin} onPiece={(id) => navigate("compose", id)} />
{:else}
  <div class="kit maker composer" data-gesture={gesture} data-testid="composer">
    <Tool {gesture} {piece} {section} {at} {edit} {taste} {seek} {cell} onCell={writeCell} {intensity} onIntensity={setIntensity} {cue} onCue={playCue}>
      <svelte:fragment slot="top">
        {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
        <header>
          <h1>{words.gestures[gesture].title}</h1>
          <p class="aside">{words.gestures[gesture].secret}</p>
        </header>
        {#if canSurprise(gesture)}
          <button class="surprise" on:click={() => piece && edit(surprise(gesture, piece, section, Math.random))} data-testid="surprise">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9ZM19 16.5v4M17 18.5h4" /></svg>
            {words.surprise}
          </button>
        {/if}
      </svelte:fragment>
      <svelte:fragment slot="bottom">
        {#if remarks.length > 0}
          <section class="remarks">
            <h2>{words.remarks.title}</h2>
            <ul data-testid="remarks">
              {#each remarks as { id, ok } (id)}
                <li class:ok>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.5 5.7 6.2.6-4.7 4.1 1.4 6.1L12 16.8 6.6 20l1.4-6.1-4.7-4.1 6.2-.6Z" /></svg>
                  {words.remarks[id]}
                </li>
              {/each}
            </ul>
          </section>
        {/if}
        {#if next}
          <div class="actions pinned">
            <button class="main" on:click={() => go(next)} data-testid="next">{words.next(words.gestures[next].name.toLowerCase())}</button>
          </div>
        {/if}
      </svelte:fragment>
    </Tool>

    <nav class="rail" aria-label={words.gesturesLabel}>
      {#each GESTURES as id}
        {@const done = remarksOn(id, piece, section)}
        <button aria-current={id === gesture ? "step" : undefined} on:click={() => go(id)} data-testid={`gesture-${id}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[id]} /></svg>
          <span>{words.gestures[id].name}</span>
          {#if done.length > 0 && done.every(({ ok }) => ok)}<i aria-hidden="true"></i>{/if}
        </button>
      {/each}
    </nav>

    <div class="transport" data-testid="transport">
      <button class="round solid" class:tuning on:click={togglePlay} aria-label={playing || tuning ? t("pause") : t("play")} data-testid="play">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing || tuning ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
      </button>
      {#if !isWhole(gesture) && piece.sections.length > 1}
        <div class="segments" role="radiogroup">
          {#each piece.sections as _, index}
            <label><input class="visually-hidden" type="radio" name="section" value={index} checked={index === section} on:change={() => write(index)} aria-label={words.section("ABC"[index])} />{"ABC"[index]}</label>
          {/each}
        </div>
      {/if}
      <span class="tuning-note" role="status">{tuning ? words.tuning : ""}</span>
      <button class="round" on:click={undo} disabled={past.length === 0} aria-label={words.undo} title={words.undo} data-testid="undo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4" /></svg>
      </button>
      <button class="round" on:click={redo} disabled={future.length === 0} aria-label={words.redo} title={words.redo} data-testid="redo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4" /></svg>
      </button>
    </div>
  </div>
{/if}
