<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import type { Gesture } from "../../compose/advice";
  import { cueOf, type CueId } from "../../compose/game";
  import { passages, type Sound } from "../../compose/perform";
  import { cellSize, type Piece } from "../../compose/piece";
  import { barOf, unswung } from "../../compose/rhythm";
  import { Player, playOnce } from "../../compose/sound/player";
  import { mod } from "../../compose/theory";
  import { bringBack, during, firstOf } from "../../compose/tide";
  import { t } from "../../ui/i18n";
  import Land from "../world/Land.svelte";
  import Skyline from "../world/Skyline.svelte";
  import { isWhole, passageAt, programmeFor, programmeIn, sameMoment, without, type Instrument } from "./listening";
  import Tool from "./Tool.svelte";
  import type { Approach, Hand } from "./tool";
  import { words } from "./words";
  import "../kit.css";
  import "../maker.css";
  import "./compose.css";
  import "../world/world.css";

  /** The drawing of a gesture, the player that lets it be heard and the way back: what the composer and the lessons share. */
  export let piece: Piece;
  /** The gesture being made. A land can also be seen whole, when there is none. */
  export let gesture: Gesture | null;
  /** One land takes the place of the seven drawings. */
  export let land = false;
  /** Only the drawing, without the controls that repeat it. */
  export let bare = false;
  /** Not even those a lesson needs. The colours of the wheel still have to be named. */
  export let alone = false;
  /** Whatever the gesture, the whole piece is heard, as it is. The drawing follows it from section to section. */
  export let whole = false;
  /** The music is there to be heard, not changed. */
  export let locked = false;
  /** The instruments of the wheel that rest, so that the others are heard better. */
  export let resting: Instrument[] = [];
  export let notice = "";
  export let playing = false;

  /** The section being written. */
  let section = 0;
  /** In a land, the passage of the tide being worked on, which may have a light of its own. */
  let passage = 0;
  /** What was last touched in a drawing: a chord, a note, a star or a passage. */
  let chosen = 0;
  /** The appearance of the theme being written apart from the others. */
  let cell: number | null = null;
  /** Layers heard when a game chooses them, null when the tide does. */
  let intensity: number | null = null;
  let past: Piece[] = [];
  let future: Piece[] = [];
  let hand: Hand | undefined;

  let root: HTMLElement;
  let ground: Land | undefined;
  /** When the drawing was first seen. */
  let seen = Infinity;
  let tuning = false;
  /** The step being heard, as it is written, null in silence. */
  let at: number | null = null;
  /** The same in the whole piece, and where a land waits for the music. */
  let now: number | null = null;
  let place = 0;
  /** Whether a hand is changing the land: until it lets go, there is no way back. */
  let held = false;
  /** Whether something of the land has the keyboard. */
  let keyed = false;
  /** The signal being heard, if any, and how to silence it. */
  let cue: CueId | null = null;
  let hushCue = () => {};
  let frame = 0;

  let opened = piece.id;
  let shown = gesture;
  let grounded = land;
  /** Where and when a hand last came down, and whether the page has turned under it since, or a list has opened or closed. */
  let last = { x: 0, y: 0, time: -Infinity };
  let turned = false;
  /** Whether that was the second half of a double click, not meant for what had just appeared under it. */
  let echo = false;
  const player = new Player(() => programme);

  $: if (piece.id !== opened) reopen(piece);
  $: if (land !== grounded) cross();
  $: if (gesture !== shown) turnTo(gesture);
  $: if (land && gesture === "tide") passage = chosen;
  $: passage = Math.min(passage, piece.tide.length - 1);
  $: section = land ? piece.tide[passage].section : Math.min(section, piece.sections.length - 1);
  $: if (cell !== null && !piece.sections[section].path[cell]?.own) cell = null;
  $: starts = passages(piece);
  /** A piece that has lost a passage is a shorter loop. */
  $: place = mod(place, starts.at(-1)!);
  /** In a land, most gestures work on one passage, in its own light. */
  $: near = land && !isWhole(gesture);
  $: lit = near ? during(piece, passage) : piece;
  $: programme = without(land ? programmeIn(piece, gesture, passage, intensity) : programmeFor(piece, whole ? null : gesture, section, intensity), resting);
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
    const heard = player.position();
    at = heard === null ? null : unswung(piece.meter, piece.swing, heard);
    now = at === null ? null : at + (near ? starts[passage] : 0);
    if (now !== null) place = now;
    if (!whole || isWhole(gesture) || at === null) return;
    const heardIn = passageAt(piece, at);
    section = piece.tide[heardIn].section;
    at -= starts[heardIn];
  }

  function reopen({ id }: Piece) {
    quiet();
    opened = id;
    section = passage = chosen = place = 0;
    cell = null;
    intensity = null;
    past = future = [];
  }

  /** From the seven drawings to one land, or back, one goes on with the same passage. */
  function cross() {
    grounded = land;
    turned = true;
    held = keyed = false;
    if (shown === "tide") passage = chosen;
    else if (isWhole(shown)) passage = passageAt(piece, place);
    else if (piece.tide[passage].section !== section) passage = Math.max(0, firstOf(piece, section));
    section = piece.tide[passage].section;
    if (land && shown !== "loop") place = starts[passage];
  }

  function turnTo(next: Gesture | null, to: Parameters<Approach>[1] = {}) {
    const before = passage;
    if (land && isWhole(shown)) passage = shown === "tide" ? chosen : passageAt(piece, place);
    passage = to.passage ?? passage;
    if (!whole && isWhole(shown) !== isWhole(next)) {
      const there = isWhole(next) ? before : passage;
      player.carry((step) => (land ? sameMoment(piece, step, piece.tide[there].section, [shown, next], there) : sameMoment(piece, step, section, [shown, next])));
    }
    gesture = shown = next;
    turned = true;
    chosen = to.chosen ?? (next === "tide" ? passage : land ? around(next) : 0);
    intensity = null;
    hand = undefined;
    cell = next === "theme" ? (to.cell ?? cell) : null;
    wait();
    void takeFocus();
  }

  /** The button that led here may have gone: whoever uses a keyboard goes on from the title. */
  export async function takeFocus() {
    await tick();
    if (document.activeElement === document.body) root?.querySelector<HTMLElement>("h1")?.focus();
  }

  // ─── In a land ─────────────────────────────────────────────────────────

  /** The chord or the star where the music is. */
  function around(next: Gesture | null): number {
    const size = next === "journey" ? barOf(piece.meter) : next === "stars" ? cellSize(piece, piece.sections[piece.tide[passage].section]) : Infinity;
    return passageAt(piece, place) === passage ? Math.floor((place - starts[passage]) / size) : 0;
  }

  /** In silence, the music waits in the passage being worked on. */
  function wait() {
    if (land && !isWhole(gesture) && passageAt(piece, place) !== passage) place = starts[passage];
  }

  const approach: Approach = (next, to = {}) => {
    if (next !== shown) return turnTo(next, to);
    if (to.passage !== undefined && to.passage !== passage) {
      passage = to.passage;
      chosen = 0;
      cell = null;
    }
    chosen = to.chosen ?? chosen;
    if (to.cell !== undefined) cell = to.cell;
    hand = undefined;
    wait();
  };

  /** The small map leads to the passage to work on, or to hear. */
  function goTo(index: number) {
    if (near || gesture === "tide") approach(gesture, { passage: index, ...(gesture === "tide" && { chosen: index }) });
    if (near) return;
    if (player.wanted) seek(starts[index]);
    else place = starts[index];
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  /** A land goes on from where it was left, a drawing starts again. */
  function whereFrom(): number {
    if (!land) return 0;
    const bar = barOf(piece.meter);
    return Math.floor((place - (near ? starts[passage] : 0)) / bar) * bar;
  }

  export async function play(from = whereFrom()) {
    hushCue();
    if (notice === words.notices.sound) notice = "";
    tuning = true;
    await tick(); // the player reads what the page has just put on the table
    await player.play(from).catch(noSound);
  }

  /** Goes on on the same beat in a piece that counts otherwise. `there` tells where a step of this one is in the next one. */
  export function carry(there: (step: number) => number) {
    player.carry(there);
  }

  /** Starts again from the first note. */
  export function replay() {
    player.stop();
    return play(0);
  }

  function togglePlay() {
    if (player.wanted) player.stop();
    else void play();
  }

  /** What a gesture has just changed, for those who write in silence. */
  function taste(sounds: Sound[]) {
    if (!player.wanted && !locked) void player.taste(sounds).catch(noSound);
  }

  export function selectedPassage() {
    if (land) return gesture==="tide" ? chosen : passage;
    if (gesture==="tide") return chosen;
    if (isWhole(gesture)) return passageAt(piece,now??place);
    return Math.max(0,firstOf(piece,section));
  }
  export function quiet() {
    player.stop();
    hushCue();
  }

  function seek(step: number) {
    ground?.rejoin();
    if (player.wanted) return player.seek(step);
    place = step;
    void play(step);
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
    chosen = 0;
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

  /** The same for who sees the piece as it is lit during a passage. */
  export function editLit(next: Piece, by?: Hand) {
    edit(near ? bringBack(piece, passage, next) : next, by);
  }

  /** Each version is later than the last, even when the clock of the machine is set back. */
  const show = (next: Piece) => (piece = { ...next, updatedAt: Math.max(Date.now(), piece.updatedAt + 1) });

  function undo() {
    const before = past.at(-1);
    if (!before || locked || held) return;
    past = past.slice(0, -1);
    future = [piece, ...future];
    hand = undefined;
    show(before);
  }

  function redo() {
    const after = future[0];
    if (!after || locked || held) return;
    future = future.slice(1);
    past = [...past, piece];
    hand = undefined;
    show(after);
  }

  /** The drawing may have opened under a hand that was still clicking. */
  const isNew = (event: Event) => event.timeStamp - seen < 300;

  /** Each time a hand comes down, a new change begins. */
  function onPress(event: PointerEvent) {
    if (event.isPrimary) hand = undefined;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    echo = turned && time - last.time < 500 && Math.hypot(x - last.x, y - last.y) < 30;
    last = { x, y, time };
    turned = false;
    // The rhythm pad opens only after a deliberate click in the panel.
    // Its first beat can already arrive while the drawing is settling.
    const beat = event.target instanceof Element && event.target.closest(".ear .pad");
    if (!echo && (!isNew(event) || beat) && !event.defaultPrevented) return;
    event.stopPropagation();
    event.preventDefault(); // a slider or a list would answer all the same
  }

  /** A finger is heard once more after it has left, as a mouse that clicks: by then the page may have turned under it. */
  function onLift(event: TouchEvent) {
    if ((turned || echo) && event.cancelable) event.preventDefault();
  }

  function onClick(event: MouseEvent) {
    const again = echo && event.detail > 0; // a key has no echo
    echo = false;
    if (!again && !(event.detail > 1 && isNew(event))) return;
    event.stopPropagation();
    event.preventDefault();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.target instanceof Element && event.target.closest("dialog")) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input:not([type=range], [type=radio], [type=checkbox]), select")) return;
    const key = event.key.toLowerCase();
    if (key === "enter" && event.repeat && target?.closest("button")) return event.preventDefault(); // held down, a key presses once
    const listens = () => root.querySelector(".ear") !== null; // the page is listening to someone
    if ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y")) {
      event.preventDefault();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    } else if (key === " " && !event.ctrlKey && !event.metaKey && !event.altKey && !event.defaultPrevented && !target?.closest("button, a, label, summary")) {
      event.preventDefault();
      if (!listens()) togglePlay();
    } else if (key === "escape" && land && gesture && !event.defaultPrevented && !listens()) approach(null);
  }
</script>

<svelte:window on:keydown={onKeydown} on:pagehide={quiet} />

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="kit maker composer" class:locked class:land class:closer={land && gesture} bind:this={root} on:pointerdown|capture={onPress} on:touchend|capture={onLift} on:click|capture={onClick} on:beforetoggle|capture={() => (turned = true)} data-gesture={gesture} data-testid="composer">
  {#if land}<Land bind:this={ground} {piece} {gesture} {passage} bind:chosen {cell} {now} bind:place {intensity} {edit} {taste} {seek} {approach} bind:held bind:keyed />{/if}
  {#if gesture}
    <Tool {gesture} piece={lit} {section} {at} edit={editLit} {taste} {seek} {cell} onCell={writeCell} {intensity} onIntensity={setIntensity} {cue} onCue={playCue} {quiet} {bare} {alone} {locked} landed={land} bind:chosen bind:resting>
      <svelte:fragment slot="top">
        {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
        <slot name="top" {lit} {section} {passage} {cell} />
      </svelte:fragment>
      <slot name="bottom" slot="bottom" {lit} {section} />
    </Tool>
  {:else}
    <div class="overhead" class:away={held || keyed}>
      <slot name="sky" {approach} />
      {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
    </div>
  {/if}

  <slot name="rail" {lit} {section} />

  <div class="transport" data-testid="transport">
    <button class="round solid" class:tuning on:click={togglePlay} aria-label={playing || tuning ? t("pause") : t("play")} data-testid="play">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing || tuning ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
    </button>
    <div class="where">
      {#if land}
        <Skyline {piece} passage={near || gesture === "tide" ? passage : passageAt(piece, now ?? place)} at={now ?? place} onPassage={goTo} />
      {:else if !whole && !isWhole(gesture) && piece.sections.length > 1}
        <div class="segments" role="radiogroup">
          {#each piece.sections as _, index}
            <label><input class="visually-hidden" type="radio" name="section" value={index} checked={index === section} on:change={() => write(index)} aria-label={words.section("ABC"[index])} />{"ABC"[index]}</label>
          {/each}
        </div>
      {/if}
      <span class="tuning-note" role="status">{tuning ? words.tuning : ""}</span>
    </div>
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
