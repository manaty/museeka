<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay, byBar, inPassage } from "./notes";
  import { CUES, cueOf, type CueId } from "../../compose/game";
  import { passageAt } from "./listening";
  import { passages, perform } from "../../compose/perform";
  import { layersOf, type Piece } from "../../compose/piece";
  import { barOf, swung, stepSeconds } from "../../compose/rhythm";
  import { mod } from "../../compose/theory";
  import { formatTime } from "../../ui/tracks";
  import { navigate } from "../router";
  import { mix, pointerIn, polar, roomIn, smooth } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import Rosette from "./Rosette.svelte";
  import { packing, takeAway, type Takeaway } from "./takeaway";
  import type { Edit } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let at: number | null;
  export let edit: Edit;
  export let seek: (step: number) => void;
  /** Layers heard when a game chooses them, null when the tide does. */
  export let intensity: number | null;
  export let onIntensity: (level: number | null) => void;
  /** The signal being heard, and how to hear one. */
  export let cue: CueId | null;
  export let onCue: (id: CueId) => void;
  export let bare = false;
  /** The land is the drawing: only the controls show. */
  export let landed = false;

  const texts = words.takeaway;
  const LETTERS = "ABC";

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  let slider: HTMLInputElement;
  let problem = "";

  $: starts = passages(piece);
  $: total = starts[starts.length - 1];
  $: step = stepSeconds(piece.meter, piece.tempo);
  $: layers = layersOf(piece);
  /** In a game, the tide is wherever the game wants it. */
  $: drawn = intensity === null ? piece : { ...piece, tide: piece.tide.map((passage) => ({ ...passage, level: intensity! })) };

  $: pitches = byBar($names ? perform(drawn).sounds : [], barOf(piece.meter));
  $: where = Math.min(piece.tide.length - 1, passageAt(piece, at ?? 0));
  $: moment = swung(piece.meter, piece.swing, at ?? 0);
  $: sounding = [...new Set(pitches(moment)
    .sort((a,b) => Number(b.part === "melody") - Number(a.part === "melody"))
    .map(n => inPassage(piece, where, moment - starts[where], n.midi)))];
  $: room = roomIn(width, height);
  $: size = Math.min(room.right - room.left, room.bottom - room.top) + (room.small ? 8 : 20);
  $: place = { x: (room.left + room.right - size) / 2, y: (room.top + room.bottom - size) / 2 };
  $: spark = polar(100, (at ?? 0) / total);

  function press(event: PointerEvent) {
    if (event.button !== 0) return;
    const { x, y } = pointerIn(event, stage);
    const [dx, dy] = [x - place.x - size / 2, y - place.y - size / 2];
    if (Math.hypot(dx, dy) > size / 2 + 12) return;
    seek(mod(Math.atan2(dx, -dy) / 2 / Math.PI, 1) * total);
  }

  function onKey(event: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const bar = barOf(piece.meter);
    seek(mod(Math.floor((at ?? 0) / bar) + by, total / bar) * bar);
  }

  /** The line a signal sings, small enough for a button. */
  function lineOf(piece: Piece, id: CueId): string {
    const { performance } = cueOf(piece, id);
    const sung = performance.sounds.filter(({ part }) => part === "melody");
    const pitches = sung.map(({ midi }) => midi);
    const [low, high] = [Math.min(...pitches), Math.max(...pitches)];
    return smooth(sung.map(({ at, midi }) => ({ x: mix(3, 45, at / performance.length), y: mix(21, 3, high === low ? 0.5 : (midi - low) / (high - low)) })));
  }

  function backToTide() {
    onIntensity(null);
    slider.focus();
  }

  async function take(what: Takeaway) {
    problem = "";
    try {
      await takeAway(what, piece);
    } catch (error) {
      console.error(error);
      problem = texts.failed;
    }
  }

  const FILES: Takeaway[] = ["song", "loop", "midi", "file"];
</script>

{#if !landed}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="stage round-trip" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} on:pointerdown={press}>
  {#if width && height}
    <div class="whole" style={`left: ${place.x}px; top: ${place.y}px; width: ${size}px`}>
      <Rosette piece={drawn} turn={at === null ? null : at / total}>
        {#each piece.tide as { section }, index}
          {@const { x, y } = polar(19.5, (starts[index] + starts[index + 1]) / 2 / total)}
          <text class="letter" {x} y={y + 1.7}>{LETTERS[section]}</text>
        {/each}
        {#if $names && sounding.length}
          <text class="note-tag" y="-8" style="font-size:5.5px;stroke-width:1.3px">{sounding[0]}</text>
        {/if}
        <text class="time" y={at === null ? 3 : 1.5}>{formatTime(at === null ? total * step : at * step)}</text>
        {#if at !== null}<text class="total" y="7.5">{formatTime(total * step)}</text>{/if}
        <path class="clasp" d="M-3.2 -100a3.2 3.2 0 0 1 6.4 0a3.2 3.2 0 0 1 -6.4 0" />
        {#if at !== null}
          {@const root = polar(34, at / total)}
          <line class="hand" x1={root.x} y1={root.y} x2={spark.x} y2={spark.y} />
          <Firefly x={spark.x} y={spark.y} size={1.9} />
        {/if}
      </Rosette>
      <div
        class="turner"
        role="slider"
        tabindex="0"
        aria-label={texts.position}
        aria-valuemin="0"
        aria-valuemax={Math.round(total * step)}
        aria-valuenow={Math.round((at ?? 0) * step)}
        aria-valuetext={formatTime((at ?? 0) * step)}
        on:keydown={onKey}
      ></div>
    </div>
  {/if}
</div>
{/if}

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={sounding} />
  {#if !bare}
    <label class="field">
      <span class="legend">{texts.name}</span>
      <input type="text" maxlength="80" value={piece.name} placeholder={words.start.untitled} on:input={(event) => edit({ ...piece, name: event.currentTarget.value }, event.currentTarget)} data-testid="piece-name" />
    </label>

    <section class="field">
      <h2>{texts.game}</h2>
      <p class="aside">{texts.gameHint}</p>
      <div class="field">
        <input
          bind:this={slider}
          type="range"
          aria-label={texts.intensity}
          min="1"
          max={layers.length}
          step="1"
          value={intensity ?? 1}
          style={`--played: ${layers.length > 1 ? (((intensity ?? 1) - 1) / (layers.length - 1)) * 100 : 0}%`}
          aria-valuetext={intensity === null ? texts.byTide : texts.heard(layers.slice(0, intensity).map(({ id }) => words.tide.parts[id].toLowerCase()))}
          on:input={(event) => onIntensity(Number(event.currentTarget.value))}
          on:click={(event) => onIntensity(Number(event.currentTarget.value))}
          data-testid="intensity"
        />
        <span class="ends"><span>{texts.calm}</span><span>{texts.danger}</span></span>
      </div>
      {#if intensity !== null}<button class="link" on:click={backToTide}>{texts.backToTide}</button>{/if}
    </section>

    <section class="field">
      <h2>{texts.cues}</h2>
      <p class="aside">{texts.cuesHint}</p>
      <div class="cues">
        {#each CUES as id}
          <button aria-pressed={cue === id} on:click={() => onCue(id)} data-testid={`cue-${id}`}>
            <svg viewBox="0 0 48 24" aria-hidden="true"><path d={lineOf(piece, id)} /></svg>
            {texts.cue[id]}
          </button>
        {/each}
      </div>
    </section>

    <section class="field">
      <h2>{texts.take}</h2>
      {#if problem}<p class="notice" role="alert">{problem}</p>{/if}
      <button class="solid parcel" disabled={$packing !== null} on:click={() => take("kit")} data-testid="take-kit">
        <strong>{texts.files.kit[0]}</strong>
        <small>{texts.files.kit[1]}</small>
      </button>
      <div class="parcels">
        {#each FILES as what}
          <button disabled={$packing !== null} on:click={() => take(what)} data-testid={`take-${what}`}>
            <strong>{texts.files[what][0]}</strong>
            <small>{texts.files[what][1]}</small>
          </button>
        {/each}
      </div>
      <div role="status">
        {#if $packing}
          <p class="aside">{texts.packing(Math.round($packing.share * 100))}</p>
          <progress max="1" value={$packing.share}></progress>
        {/if}
      </div>
      <p class="aside">{texts.credit}</p>
    </section>

    <section class="field">
      <h2>{texts.island}</h2>
      <p class="aside">{texts.islandHint}</p>
      <button on:click={() => navigate("music", piece.id)} data-testid="to-island">{texts.grow}</button>
    </section>
  {/if}
  <slot name="bottom" />
</aside>
