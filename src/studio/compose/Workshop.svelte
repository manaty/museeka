<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import type { Gesture } from "../../compose/advice";
  import { cueOf, type CueId } from "../../compose/game";
  import type { Sound } from "../../compose/perform";
  import type { Piece } from "../../compose/piece";
  import { Player, playOnce } from "../../compose/sound/player";
  import { t } from "../../ui/i18n";
  import { programmeFor, isWhole, sameMoment } from "./listening";
  import Tool from "./Tool.svelte";
  import type { Hand } from "./tool";
  import { words } from "./words";
  import "../kit.css";
  import "../maker.css";
  import "./compose.css";

  /** The drawing of a gesture, the player that lets it be heard and the way back: what the composer and the lessons share. */
  export let piece: Piece;
  export let gesture: Gesture;
  /** Only the drawing, without the controls that repeat it. */
  export let bare = false;
  /** The music is there to be heard, not changed. */
  export let locked = false;
  export let notice = "";
  export let playing = false;

  /** The section being written. */
  let section = 0;
  /** The appearance of the theme being written apart from the others. */
  let cell: number | null = null;
  /** Layers heard when a game chooses them, null when the tide does. */
  let intensity: number | null = null;
  let past: Piece[] = [];
  let future: Piece[] = [];
  let hand: Hand | undefined;

  let root: HTMLElement;
  /** When the drawing was first seen. */
  let seen = Infinity;
  let tuning = false;
  /** The step being heard, null in silence. */
  let at: number | null = null;
  /** The signal being heard, if any, and how to silence it. */
  let cue: CueId | null = null;
  let hushCue = () => {};
  let frame = 0;

  let opened = piece.id;
  let shown = gesture;
  const player = new Player(() => programme);

  $: if (piece.id !== opened) reopen(piece);
  $: if (gesture !== shown) turnTo(gesture);
  $: section = Math.min(section, piece.sections.length - 1);
  $: if (cell !== null && !piece.sections[section].path[cell]?.own) cell = null;
  $: programme = programmeFor(piece, gesture, section, intensity);
  $: if (programme) void player.refresh().catch(noSound);

  onMount(() => {
    frame = requestAnimationFrame(loop);
    void takeFocus();
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    hushCue();
    player.stop();
  });

  function loop(time: number) {
    frame = requestAnimationFrame(loop);
    seen = Math.min(seen, time);
    playing = player.playing;
    tuning = player.wanted && !playing;
    at = player.position();
  }

  function reopen({ id }: Piece) {
    quiet();
    opened = id;
    section = 0;
    cell = null;
    intensity = null;
    past = future = [];
  }

  function turnTo(next: Gesture) {
    if (isWhole(shown) !== isWhole(next)) player.carry((step) => sameMoment(piece, step, section, [shown, next]));
    shown = next;
    intensity = null;
    hand = undefined;
    if (next !== "theme") cell = null;
    void takeFocus();
  }

  /** The button that led here may have gone: whoever uses a keyboard goes on from the title. */
  export async function takeFocus() {
    await tick();
    if (document.activeElement === document.body) root?.querySelector<HTMLElement>(".panel h1")?.focus();
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  export async function play(from = 0) {
    hushCue();
    if (notice === words.notices.sound) notice = "";
    tuning = true;
    await tick(); // the player reads what the page has just put on the table
    await player.play(from).catch(noSound);
  }

  /** Starts again from the first note. */
  export function replay() {
    player.stop();
    return play();
  }

  function togglePlay() {
    if (player.wanted) player.stop();
    else void play();
  }

  /** What a gesture has just changed, for those who write in silence. */
  function taste(sounds: Sound[]) {
    if (!player.wanted && !locked) void player.taste(sounds).catch(noSound);
  }

  export function quiet() {
    player.stop();
    hushCue();
  }

  function seek(step: number) {
    if (player.wanted) player.seek(step);
    else void play(step);
  }

  /** Tries how the game will use the music. */
  function setIntensity(level: number | null) {
    intensity = level;
    if (level !== null && !player.wanted) void play();
  }

  async function playCue(id: CueId) {
    quiet();
    if (cue === id) return void (cue = null);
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

  function write(index: number) {
    section = index;
    cell = null;
    hand = undefined;
  }

  function writeCell(index: number | null) {
    cell = index;
    hand = undefined;
    if (index !== null) gesture = "theme";
    void takeFocus();
  }

  // ─── Writing ───────────────────────────────────────────────────────────

  /** Changes the piece. All the moves of one hand count as a single change. */
  export function edit(next: Piece, by?: Hand) {
    if (locked) return;
    if (!by || by !== hand) {
      past = [...past.slice(-99), piece];
      future = [];
    }
    hand = by;
    show(next);
  }

  /** Each version is later than the last, even when the clock of the machine is set back. */
  const show = (next: Piece) => (piece = { ...next, updatedAt: Math.max(Date.now(), piece.updatedAt + 1) });

  function undo() {
    const before = past.at(-1);
    if (!before || locked) return;
    past = past.slice(0, -1);
    future = [piece, ...future];
    hand = undefined;
    show(before);
  }

  function redo() {
    const after = future[0];
    if (!after || locked) return;
    future = future.slice(1);
    past = [...past, piece];
    hand = undefined;
    show(after);
  }

  /** Each time a hand comes down, a new change begins. */
  function onPress(event: PointerEvent) {
    if (event.isPrimary) hand = undefined;
    if (isEcho(event)) event.stopPropagation();
  }

  /** The second half of a double click is not meant for what has just appeared under it. */
  const isEcho = (event: Event) => event.timeStamp - seen < 300;
  function onClick(event: MouseEvent) {
    if (event.detail < 2 || !isEcho(event)) return;
    event.stopPropagation();
    event.preventDefault();
  }

  function onKeydown(event: KeyboardEvent) {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input:not([type=range], [type=radio], [type=checkbox]), select")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    } else if (key === " " && !event.ctrlKey && !event.metaKey && !event.altKey && !event.defaultPrevented && !target?.closest("button, a, label, summary")) {
      event.preventDefault();
      if (!root.querySelector(".ear")) togglePlay(); // the music keeps quiet while the page listens to someone
    }
  }
</script>

<svelte:window on:keydown={onKeydown} />

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="kit maker composer" class:locked bind:this={root} on:pointerdown|capture={onPress} on:click|capture={onClick} data-gesture={gesture} data-testid="composer">
  <Tool {gesture} {piece} {section} {at} {edit} {taste} {seek} {cell} onCell={writeCell} {intensity} onIntensity={setIntensity} {cue} onCue={playCue} {quiet} {bare} {locked}>
    <svelte:fragment slot="top">
      {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
      <slot name="top" {section} {cell} />
    </svelte:fragment>
    <slot name="bottom" slot="bottom" {section} />
  </Tool>

  <slot name="rail" {section} />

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
    {#if !locked}
      <button class="round" on:click={undo} disabled={past.length === 0} aria-label={words.undo} title={words.undo} data-testid="undo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4" /></svg>
      </button>
      <button class="round" on:click={redo} disabled={future.length === 0} aria-label={words.redo} title={words.redo} data-testid="redo">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5l4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4" /></svg>
      </button>
    {/if}
  </div>
</div>
