<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay, byBar, inPassage } from "./notes";
  import { library, type Entry } from "../sound/library";
  import { t } from "../../ui/i18n";
  import { onMount, tick } from "svelte";
  import { contrast } from "../../compose/inspire";
  import { passages, perform } from "../../compose/perform";
  import { COUNTER_ROLES, editSection, fit, layersOf, type Part, type Piece } from "../../compose/piece";
  import { barOf, swung } from "../../compose/rhythm";
  import { LONGEST, movePart, removePassage, repeatPassage, setPassage, togglePart } from "../../compose/tide";
  import { CHOICES, type PartId, type VoiceId } from "../../compose/voices";
  import { between, mayDraw, mix, pointerIn, roomIn, tint } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { passageAt, sample } from "./listening";
  import type { Edit, Hand, Taste } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  /** Listens from a step of the piece. */
  export let seek: (step: number) => void = () => {};
  export let bare = false;
  /** The land is the drawing: only the controls show. */
  export let landed = false;
  export let chosen = 0;

  const texts = words.tide;
  let creations: Entry[] = [];
  onMount(() => {
    void library().then(items => creations = items).catch(() => {});
  });

  function chooseVoice(id: PartId, choice: string) {
    if (choice === "embedded") return;
    const sound = creations.find(item => item.id === choice);
    setPart(id, sound ? { recipe: sound.recipe } : { voice: choice as VoiceId, recipe: undefined });
  }

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  let list: HTMLUListElement;
  let drag: { finger: number; index: number; y: number; from: Piece; moved: boolean } | null = null;

  $: ({ tide, sections } = piece);
  $: if (chosen >= tide.length) chosen = tide.length - 1;
  $: layers = layersOf(piece);
  $: starts = passages(piece);
  $: total = starts[starts.length - 1];

  $: room = roomIn(width, height);
  $: left = room.left + (room.small ? 0 : 6);
  $: roof = room.top + (room.small ? 22 : 34);
  $: band = (room.bottom - roof) / Math.max(1, layers.length);
  $: x = (step: number) => mix(left, room.right, step / total);
  $: y = (level: number) => room.bottom - level * band;

  /**
   * Every note of every part, as if the tide were always high: what the water covers will be heard.
   * A piece has thousands of them, so those that look alike are drawn in one stroke.
   */
  $: full = perform({ ...piece, swing: undefined, tide: tide.map((block) => ({ ...block, level: layers.length })) });
  $: marks = () => {
    const strokes = new Map<string, { color: string; opacity: number; path: string }>();
    for (const [layer, { id }] of layers.entries()) {
      const sounds = full.sounds.filter(({ part }) => part === id);
      const pitches = sounds.map(({ midi }) => midi);
      const [low, high] = [Math.min(...pitches), Math.max(...pitches)];
      for (const { at, length, midi, velocity } of sounds) {
        const color = id === "drums" ? "#fff6e6" : tint(midi % 12, 0.82, 0.13);
        const opacity = 0.45 + Math.round(velocity * 5) * 0.11;
        const stroke = strokes.get(color + opacity) ?? { color, opacity, path: "" };
        const width = id === "drums" ? 0 : Math.max(0, x(at + length) - x(at) - 4.7);
        const height = y(layer) - mix(0.2, 0.8, high === low ? 0.5 : (midi - low) / (high - low)) * band;
        stroke.path += `M${(x(at) + 1.6).toFixed(1)} ${height.toFixed(1)}h${width.toFixed(1)}`;
        strokes.set(color + opacity, stroke);
      }
    }
    return [...strokes.values()];
  };

  /** The surface is flat along a passage, and slopes where two of them meet. */
  $: slope = Math.min(26, (x(starts[1] ?? total) - left) / 3);
  $: surface = tide
    .map(({ level }, index) => {
      const [start, end] = [x(starts[index]), x(starts[index + 1])];
      const [from, to] = [index ? start + slope : start, index < tide.length - 1 ? end - slope : end];
      const rise = index ? `C${start} ${y(tide[index - 1].level)} ${start} ${y(level)} ${from} ${y(level)}` : `M0 ${y(level)}`;
      return `${rise}H${index < tide.length - 1 ? to : width}`;
    })
    .join("");

  $: passage = at === null ? -1 : Math.min(passageAt(piece, at), tide.length - 1);
  $: pitches = byBar($names ? full.sounds : [], barOf(piece.meter));
  $: where = passage < 0 ? chosen : passage;
  $: step = swung(piece.meter, piece.swing, at ?? starts[where]);
  $: named = pitches(step).filter(n => layers.slice(0, tide[where].level).some(part => part.id === n.part))
    .map(n => ({ part: n.part, name: inPassage(piece, where, step - starts[where], n.midi) }));
  $: float = () => {
    if (at === null) return null;
    const here = x(at);
    const near = [passage, passage + 1].find((index) => index > 0 && index < tide.length && Math.abs(here - x(starts[index])) < slope);
    if (near === undefined) return { x: here, y: y(tide[passage].level) };
    const share = (here - x(starts[near]) + slope) / (slope * 2);
    return { x: here, y: mix(y(tide[near - 1].level), y(tide[near].level), share * share * (3 - 2 * share)) };
  };
  $: firefly = at === null || passage < 0 ? null : float();

  const nameOf = (part: PartId) => texts.parts[part];
  $: heard = (level: number) => layers.slice(0, level).map(({ id }) => nameOf(id).toLowerCase()).join(", ");

  // ─── Writing ───────────────────────────────────────────────────────────

  function flood(index: number, level: number, hand?: Hand, from = piece) {
    const next = between(level, 1, layers.length);
    const before = tide[index].level;
    if (next === before) return;
    edit(setPassage(from, index, { level: next }), hand);
    // The part the water has just reached introduces itself.
    if (next > before) taste(sample(piece, tide[index].section, 0, barOf(piece.meter), [layers[next - 1].id]));
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag)) return;
    const point = pointerIn(event, stage);
    const step = ((point.x - left) / (room.right - left)) * total;
    if (step < 0 || step >= total || point.y < room.top - 10) return;
    stage.setPointerCapture(event.pointerId);
    chosen = Math.min(passageAt(piece, step), tide.length - 1);
    drag = { finger: event.pointerId, index: chosen, y: point.y, from: piece, moved: false };
  }

  function pull(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const point = pointerIn(event, stage);
    drag.moved ||= Math.abs(point.y - drag.y) > 5;
    if (drag.moved) flood(drag.index, Math.round((room.bottom - point.y) / band), drag, drag.from);
  }

  function release(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    // A tap does not move the water: it dips an ear in it.
    if (event.type === "pointerup" && !drag.moved) seek(between(((pointerIn(event, stage).x - left) / (room.right - left)) * total, 0, total - 1));
    drag = null;
  }

  function onKey(event: KeyboardEvent, index: number) {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    chosen = index;
    flood(index, tide[index].level + by, `passage ${index}`);
  }

  const setPart = (id: PartId, change: Partial<Part>, hand?: Hand) =>
    edit({ ...piece, parts: piece.parts.map((part) => (part.id === id ? { ...part, ...change } : part)) }, hand);

  /** The part goes to the other end of the list, and the keyboard with it. */
  async function toggle(id: PartId) {
    edit(togglePart(piece, id));
    await tick();
    list.querySelector<HTMLInputElement>(`input[value="${id}"]`)?.focus();
  }

  /** Writes another landscape, and lets it be heard before the last passage. */
  function answer() {
    const model = sections[tide[chosen].section];
    const next = [...sections, contrast(piece, model, Math.random)];
    const place = Math.max(1, tide.length - 1);
    const passage = { section: next.length - 1, level: Math.max(1, layers.length - 1) };
    edit(fit({ ...piece, sections: next, tide: tide.length < LONGEST ? [...tide.slice(0, place), passage, ...tide.slice(place)] : tide }));
    chosen = place;
  }

  const rewrite = () => edit(editSection(piece, tide[chosen].section, () => contrast(piece, sections[0], Math.random)));
</script>

{#if !landed}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="stage tide" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} on:pointerdown={press} on:pointermove={pull} on:pointerup={release} on:pointercancel={release}>
  {#if width && height}
    <svg class="drawing" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id="tide-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#131a45" /><stop offset="1" stop-color="#2b2a5e" /></linearGradient>
        <linearGradient id="tide-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f9fc0" stop-opacity="0.62" /><stop offset="1" stop-color="#0b3f73" stop-opacity="0.95" /></linearGradient>
        <clipPath id="tide-under"><path d={`${surface}V${height}H0Z`} /></clipPath>
        <g id="tide-marks" stroke-width="3.2" stroke-linecap="round">
          {#each marks() as { color, opacity, path }}<path d={path} stroke={color} {opacity} />{/each}
        </g>
      </defs>
      <rect {width} {height} fill="url(#tide-air)" />
      <use href="#tide-marks" opacity="0.2" />
      <g clip-path="url(#tide-under)">
        <rect {width} {height} fill="url(#tide-water)" />
        {#if passage >= 0}<rect class="hearing" x={x(starts[passage])} y={roof} width={x(starts[passage + 1]) - x(starts[passage])} {height} />{/if}
        <use href="#tide-marks" />
      </g>
      {#each layers as { id, voice }, layer}
        {#if layer}<line class="stratum" x1={left} x2={room.right} y1={y(layer)} y2={y(layer)} />{/if}
        <text class="layer-name" x={left + 10} y={y(layer) - band + (room.small ? 13 : 20)}>{nameOf(id)}{#if !room.small}<tspan class="voice" dx="8">{texts.voices[voice]}</tspan>{/if}{#if $names}<tspan class="note-tag lit" dx="10">{named.filter(n => n.part === id).map(n => n.name).join(" · ")}</tspan>{/if}</text>
      {/each}
      <path class="surface" d={surface} />

      {#each tide as { section, level }, index}
        {@const [start, end] = [x(starts[index]), x(starts[index + 1])]}
        <g class="passage" class:chosen={index === chosen}>
          {#if index}<line class="shore-line" x1={start} x2={start} y1={roof - 18} y2={room.bottom} />{/if}
          <rect class="roof" x={start + 3} y={roof - (room.small ? 20 : 28)} width={Math.max(0, end - start - 6)} height={room.small ? 17 : 22} rx="8" />
          <text text-anchor="middle" x={(start + end) / 2} y={roof - (room.small ? 7 : 12)}>{"ABC"[section]}</text>
          <g
            class="buoy"
            role="slider"
            tabindex="0"
            aria-label={texts.passage(index + 1, "ABC"[section])}
            aria-orientation="vertical"
            aria-valuemin="1"
            aria-valuemax={layers.length}
            aria-valuenow={level}
            aria-valuetext={heard(level)}
            data-testid={`passage-${index + 1}`}
            on:keydown={(event) => onKey(event, index)}
          >
            <rect x={(start + end) / 2 - 24} y={y(level) - 14} width="48" height="28" rx="14" fill="transparent" />
            <rect class="float" x={(start + end) / 2 - 17} y={y(level) - 4.5} width="34" height="9" rx="4.5" />
          </g>
        </g>
      {/each}
    </svg>
    <!-- On a sheet of its own: the sea is not painted again each time it moves. -->
    <svg class="drawing over" aria-hidden="true">{#if firefly}<Firefly x={firefly.x} y={firefly.y - 7} />{/if}</svg>
  {/if}
</div>
{/if}

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={[...new Set(named.map(n => n.name))]} />
  {#if !bare}
    <section class="field">
      <h2>{texts.passageName(chosen + 1)}</h2>
      {#if sections.length > 1}
        <div class="segments" role="radiogroup" aria-label={texts.which}>
          {#each sections as _, index}
            <label><input class="visually-hidden" type="radio" name="passage-section" value={index} checked={tide[chosen].section === index} on:change={() => edit(setPassage(piece, chosen, { section: index }))} />{words.section("ABC"[index])}</label>
          {/each}
        </div>
      {/if}
      <div class="pair">
        <button on:click={() => { edit(repeatPassage(piece, chosen)); chosen += 1; }} disabled={tide.length >= LONGEST} data-testid="repeat">{texts.repeat}</button>
        <button on:click={() => edit(removePassage(piece, chosen))} disabled={tide.length < 2}>{texts.remove}</button>
      </div>
      {#if sections.length < 3}
        <button on:click={answer} data-testid="contrast">{texts.contrast("ABC"[sections.length])}</button>
      {:else if tide[chosen].section > 0}
        <button on:click={rewrite}>{texts.rewrite("ABC"[tide[chosen].section])}</button>
      {/if}
    </section>

    <section class="field">
      <h2>{texts.layers}</h2>
      <ul class="layers" bind:this={list}>
        {#each [...layers].reverse() as { id, voice, volume, recipe }, index (id)}
          <li>
            <label class="tick"><input type="checkbox" value={id} checked disabled={layers.length < 2} on:change={() => toggle(id)} />{nameOf(id)}</label>
            <button class="round" on:click={() => edit(movePart(piece, id, 1))} disabled={index === 0} aria-label={texts.up(nameOf(id))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" /></svg></button>
            <button class="round" on:click={() => edit(movePart(piece, id, -1))} disabled={index === layers.length - 1} aria-label={texts.down(nameOf(id))}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10l6 6 6-6" /></svg></button>
            <select value={recipe ? "embedded" : voice} aria-label={texts.voiceOf(nameOf(id))} on:change={(event) => chooseVoice(id, event.currentTarget.value)} data-testid={`voice-${id}`}>
              {#if recipe}<option value="embedded">♪ {recipe.name}</option>{/if}
              {#if creations.length && id !== "drums"}
                <optgroup label={t("studio_sounds_title")}>
                  {#each creations as item}<option value={item.id}>{item.recipe.name}</option>{/each}
                </optgroup>
              {/if}
              {#each CHOICES[id] as choice}<option value={choice}>{texts.voices[choice]}</option>{/each}
            </select>
            <input type="range" min="0" max="2" step="0.05" value={volume} style={`--played: ${volume * 50}%`} aria-label={texts.volume(nameOf(id))} on:input={(event) => setPart(id, { volume: Number(event.currentTarget.value) }, event.currentTarget)} />
          </li>
        {/each}
        {#each piece.parts.filter(({ on }) => !on) as { id } (id)}
          <li class="out"><label class="tick"><input type="checkbox" value={id} checked={false} on:change={() => toggle(id)} data-testid={`join-${id}`} />{nameOf(id)}</label></li>
        {/each}
      </ul>
    </section>

    {#if layers.some(({ id }) => id === "counter")}
      <fieldset class="field">
        <legend>{texts.counter}</legend>
        <div class="segments">
          {#each COUNTER_ROLES as role}
            <label><input class="visually-hidden" type="radio" name="counter" value={role} checked={piece.counter === role} on:change={() => edit({ ...piece, counter: role })} />{texts.roles[role][0]}</label>
          {/each}
        </div>
        <p class="aside">{texts.roles[piece.counter][1]}</p>
      </fieldset>
    {/if}
  {/if}
  <slot name="bottom" />
</aside>
