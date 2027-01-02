<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay } from "./notes";
  import { tick } from "svelte";
  import { canListen } from "../../compose/ear/microphone";
  import { follow } from "../../compose/inspire";
  import { melodyOf } from "../../compose/melody";
  import { cellSize, editSection, layBare, writeNotes, type Piece } from "../../compose/piece";
  import { barOf, beatOf, RHYTHMS, weightOf } from "../../compose/rhythm";
  import { pitchName, chordName, climb, inChord, mod, rootOf, scaleUnder, STEPS, stepName } from "../../compose/theory";
  import { dance, heightAt, HIGHEST, hopsOf, hush, LOWEST, merge, split, stretch, themeOf, trace, within, type Hop, type ThemeNote } from "../../compose/theme";
  import { locale } from "../../ui/i18n";
  import { mayDraw, mix, pointerIn, roomIn, smooth, tint, type Point } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { flight } from "./flight";
  import HumPad from "./HumPad.svelte";
  import { sample } from "./listening";
  import TapPad from "./TapPad.svelte";
  import type { Edit, Hand, Taste } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let section: number;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  /** The appearance of the theme being written apart, or null for the theme itself. */
  export let cell: number | null = null;
  export let onCell: (cell: number | null) => void = () => {};
  export let bare = false;
  /** Silences the music, for the time of listening to someone. */
  export let quiet: () => void = () => {};
  /** The land is the drawing: only the controls show. */
  export let landed = false;
  /** The note last touched. */
  export let chosen = 0;

  const texts = words.theme;
  const HEIGHTS = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, index) => LOWEST + index);

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  type Drag = { finger: number } & ({ kind: "line"; last: Point } | { kind: "landing"; hops: Hop[]; index: number });
  let drag: Drag | null = null;
  /** What the pad over the drawing listens to, and what came of it. */
  let ear: "tap" | "hum" | null = null;
  let caught: { notes: number; hummed: boolean } | null = null;
  let problem = "";
  let opener: Element | null = null;

  $: ({ meter, mode, tonic } = piece);
  $: part = piece.sections[section];
  $: own = cell !== null && part.path[cell]?.own ? cell : null;
  $: notes = own === null ? part.theme : part.path[own].own!;
  $: if (chosen >= notes.length) chosen = Math.max(0, notes.length - 1);
  $: size = cellSize(piece, part);
  $: bar = barOf(meter);
  $: hops = hopsOf(notes, size);
  $: first = (own ?? 0) * size;
  $: chords = part.chords.slice(first / bar, first / bar + part.span);

  $: sung = melodyOf(piece, layBare(piece, section, own).sections[section]);
  $: heard = sung.filter(({ cell: of }) => of === (own ?? 0)).map((note) => ({ ...note, at: note.at - first }));

  $: sungName = (note: { semitones: number; at: number }) =>
    pitchName(piece, tonic + note.semitones, locale, chords[Math.floor(note.at / bar)]);
  $: room = roomIn(width, height);
  $: left = room.left + (room.small ? 32 : 56);
  $: ground = room.bottom - (room.small ? 14 : 26);
  $: roof = room.top + (room.small ? 20 : 34);
  $: floor = mix(roof, ground, room.small ? 0.66 : 0.72);
  $: x = (step: number) => mix(left, room.right, step / size);
  $: y = (step: number) => mix(floor, roof, (step - LOWEST) / (HIGHEST - LOWEST));
  $: colorOf = (step: number, bar: number) => mod(tonic + climb(scaleUnder(mode, chords[bar] ?? chords[0]), step), 12);
  /** Fingers cannot aim at a sixteenth note on a small screen. */
  $: grid = (room.right - left) / size > 13 ? 1 : 2;

  $: local = at === null ? null : at % size;
  $: turn = at === null ? 0 : Math.floor(at / size);
  $: line = melodyOf(piece, part).filter(({ cell: of }) => of === turn).map((note) => ({ ...note, at: note.at - turn * size }));
  $: heads = heard.map((note) => ({ x: x(note.at), y: y(note.step) }));

  function comet({ at, length, step }: ThemeNote, head: number): string {
    const [from, to, level] = [x(at), x(at + length) - 3, y(step)];
    return `M${from} ${level - head}C${mix(from, to, 0.5)} ${level - head} ${mix(from, to, 0.8)} ${level - 1} ${to} ${level}C${mix(from, to, 0.8)} ${level + 1} ${mix(from, to, 0.5)} ${level + head} ${from} ${level + head}Z`;
  }

  function hop({ at, length }: { at: number; length: number }, from: number, to: number, base: number, top: number): string {
    const [start, end] = [mix(from, to, at), mix(from, to, at + length)];
    return `M${start} ${base}Q${(start + end) / 2} ${base - top * 2} ${end} ${base}`;
  }
  $: leap = (length: number) => Math.min(ground - floor - 14, (ground - floor) * (0.2 + length / bar));

  // ─── Writing ───────────────────────────────────────────────────────────

  function write(next: ThemeNote[], hand?: Hand): Piece {
    const changed = writeNotes(piece, section, own, next);
    edit(changed, hand);
    return changed;
  }

  function listen(changed: Piece, from: number, steps: number) {
    taste(sample(layBare(changed, section, own), section, first + from, first + from + steps, ["melody"]));
  }

  function rewrite(next: Hop[], from: number) {
    listen(write(themeOf(next)), from, bar);
  }

  const placeOf = ({ x, y }: Point) => ({ at: ((x - left) / (room.right - left)) * size, step: LOWEST + ((floor - y) / (floor - roof)) * (HIGHEST - LOWEST) });

  function draw(from: Point, to: Point, stroke: Drag) {
    const { theme, under, touched } = trace(notes, placeOf(from), placeOf(to));
    if (under >= 0) chosen = under;
    if (touched >= 0) listen(write(theme, stroke), theme[touched].at, 1);
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag) || ear) return;
    const point = pointerIn(event, stage);
    if (point.y > floor + 12) return;
    stage.setPointerCapture(event.pointerId);
    drag = { finger: event.pointerId, kind: "line", last: point };
    draw(point, point, drag);
  }

  function pull(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const point = pointerIn(event, stage);
    if (drag.kind === "line") {
      draw(drag.last, point, drag);
      drag.last = point;
      return;
    }
    const landing = Math.round((((point.x - left) / (room.right - left)) * size) / grid) * grid;
    const [hop, next] = [drag.hops[drag.index], drag.hops[drag.index + 1]];
    const swallowed = landing <= hop.at || landing >= next.at + next.length;
    write(themeOf(swallowed ? merge(drag.hops, drag.index) : stretch(drag.hops, drag.index, landing)), drag);
  }

  function release(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    if (drag.kind === "landing") listen(piece, drag.hops[drag.index].at, bar);
    drag = null;
  }

  function grab(event: PointerEvent, index: number) {
    if (!mayDraw(event, drag)) return;
    event.stopPropagation();
    stage.setPointerCapture(event.pointerId);
    drag = { finger: event.pointerId, kind: "landing", hops, index };
  }

  const jump = (index: number) => rewrite(hops[index].step === null ? hush(hops, index) : split(hops, index, meter), hops[index].at);
  $: chosenHop = hops.findIndex(({ at }) => at === notes[chosen]?.at);

  function onNote(event: KeyboardEvent, index: number) {
    const up = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    const gone = event.key === "Delete" || event.key === "Backspace";
    if (!up && !gone) return;
    event.preventDefault();
    chosen = index;
    if (gone) return void silence(index);
    const next = notes.map((note, each) => (each === index ? { ...note, step: within(note.step + up!) } : note));
    listen(write(next, `note ${index}`), notes[index].at, 1);
  }

  async function silence(index: number) {
    if (notes.length < 2) return;
    rewrite(hush(hops, hops.findIndex(({ at }) => at === notes[index].at)), 0);
    await tick();
    // The last note leaves the keyboard to the one before it.
    if (index === notes.length) stage?.querySelectorAll<SVGElement>(".grip")[index - 1]?.focus();
  }

  function onLanding(event: KeyboardEvent, index: number) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    write(themeOf(stretch(hops, index, hops[index + 1].at + by * grid)), `landing ${index}`);
  }

  function onHop(event: KeyboardEvent, index: number) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    jump(index);
  }

  function setSpan(span: 1 | 2) {
    if (span === part.span) return;
    edit(
      editSection(piece, section, ({ theme }) => ({
        span,
        theme: span === 1 ? theme : [...theme, ...theme.map((note) => ({ ...note, at: note.at + bar }))]
      }))
    );
  }

  // ─── Listening to someone ──────────────────────────────────────────────

  function open(kind: "tap" | "hum") {
    quiet();
    caught = null;
    problem = "";
    opener = document.activeElement;
    ear = kind;
  }

  function close(reason = "") {
    ear = null;
    problem = reason;
    leaveKeyboard();
  }

  /** The keyboard goes back to the button that opened the pad. */
  function leaveKeyboard() {
    if (opener instanceof HTMLElement) opener.focus();
  }

  function receive(next: ThemeNote[], span: 1 | 2) {
    const hummed = ear === "hum";
    close();
    caught = { notes: next.length, hummed };
    const changed = own === null ? editSection(piece, section, () => ({ span, theme: next })) : write(next);
    if (own === null) edit(changed);
    listen(changed, 0, span * bar);
  }

  function harmonize() {
    const changed = editSection(piece, section, (part) => ({ chords: follow(piece, part) }));
    edit(changed);
    caught = null;
    leaveKeyboard();
    taste(sample(changed, section, 0, 2 * size, ["melody", "pad", "bass"]));
  }

  const lengths = (hops: Hop[]) => hops.map(({ length, step }) => (step === null ? -length : length)).join();
  const ahead = (rhythm: number[]) => rhythm.map((length, index) => ({ at: rhythm.slice(0, index).reduce((sum, each) => sum + Math.abs(each), 0), length: Math.abs(length), silent: length < 0 }));
</script>

{#if !landed || ear}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="stage comets" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} on:pointerdown={press} on:pointermove={pull} on:pointerup={release} on:pointercancel={release}>
  {#if width && height && !landed}
  <svg class="drawing" viewBox={`0 0 ${width} ${height}`}>
    <defs>
      <linearGradient id="comet-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101a45" /><stop offset="0.72" stop-color="#26235c" /><stop offset="1" stop-color="#0d1434" /></linearGradient>
      {#each heard as { step, at }, index}
        {@const color = colorOf(step, Math.floor(at / bar))}
        <linearGradient id={`comet-${index}`}><stop offset="0" stop-color={tint(color, 0.85, 0.13)} /><stop offset="1" stop-color={tint(color)} stop-opacity="0.12" /></linearGradient>
      {/each}
    </defs>
    <rect {width} {height} fill="url(#comet-sky)" />

    {#each chords as chord, index}
      {@const [start, end] = [x(index * bar), x((index + 1) * bar)]}
      <g class="bar" class:sounding={local !== null && Math.floor(local / bar) === index}>
        <rect x={start + 2} y={roof - 12} width={end - start - 4} height={ground - roof + 12} rx="14" fill={tint(rootOf(piece, chord), 0.7, 0.12)} />
      </g>
      <text class="edge" x={start + 14} y={roof - (room.small ? 16 : 22)}>{chordName(piece, chord, locale)}</text>
      {#each HEIGHTS as step}
        {@const holds = inChord(mode, chord, step)}
        <line class="string" class:holds class:home={mod(step, STEPS) === 0} x1={start + 8} x2={end - 8} y1={y(step)} y2={y(step)} stroke={tint(colorOf(step, index), 0.8, holds ? 0.13 : 0.04)} />
      {/each}
    {/each}
    {#each HEIGHTS as step}
      {#if $names !== false && (!room.small || mod(step, STEPS) === 0 || mod(step, STEPS) === 4)}
        <text class="edge" class:home={mod(step, STEPS) === 0} x={left - (room.small ? 13 : 18)} y={y(step) + 4} text-anchor="end">{stepName(piece, step, locale)}</text>
      {/if}
    {/each}

    <path class="line" d={smooth(heads)} />
    {#each heard as note, index}
      {@const drawn = notes[index]}
      {@const sounding = local !== null && local >= note.at && local < note.at + note.length && turn === (own ?? turn)}
      {@const pulled = drawn && drawn.step !== note.step && notes.length === heard.length}
      {#if pulled}
        <line class="pulled" x1={x(note.at)} x2={x(note.at)} y1={y(drawn.step)} y2={y(note.step)} />
        <circle class="drawn" cx={x(note.at)} cy={y(drawn.step)} r="5" />
      {/if}
      <path d={comet(note, room.small ? 6 : 9)} fill={`url(#comet-${index})`} />
      <circle class="head" class:sounding class:chosen={index === chosen} cx={x(note.at)} cy={y(note.step)} r={(room.small ? 8 : 11) * (sounding ? 1.25 : 1)} fill={tint(colorOf(note.step, Math.floor(note.at / bar)), 0.88, 0.12)} />
      {#if $names && (sounding || index === chosen || x(heard[index+1]?.at ?? size) - x(note.at) >= 8 * sungName(note).length + 4)}
        <text class="note-tag" class:lit={sounding || index === chosen} text-anchor="middle" x={x(note.at)} y={y(note.step) + (note.step === HIGHEST ? 24 : -16)}>{sungName(note)}</text>
      {/if}
      <g
        class="grip"
        role="slider"
        tabindex="0"
        aria-label={texts.note(index + 1)}
        aria-orientation="vertical"
        aria-valuemin={LOWEST}
        aria-valuemax={HIGHEST}
        aria-valuenow={drawn?.step ?? note.step}
        aria-valuetext={pulled ? texts.pulled(stepName(piece, drawn.step, locale), sungName(note)) : sungName(note)}
        data-testid={`note-${index + 1}`}
        on:keydown={(event) => onNote(event, index)}
      ><circle cx={x(note.at)} cy={y(note.step)} r={room.small ? 13 : 17} /></g>
    {/each}

    {#each { length: size + 1 } as _, step}
      {#if step % beatOf(meter) === 0 || step % 2 === 0}
        <line class="tick" x1={x(step)} x2={x(step)} y1={ground} y2={ground + (step % bar === 0 ? 11 : 3 + weightOf(meter, step) * 7)} />
      {/if}
    {/each}
    <line class="ground" x1={left} x2={room.right} y1={ground} y2={ground} />
    {#each hops as step, index}
      {@const silent = step.step === null}
      {@const color = silent ? "" : tint(colorOf(step.step ?? 0, Math.floor(step.at / bar)))}
      <g
        class="hop"
        class:silent
        class:sounding={local !== null && local >= step.at && local < step.at + step.length}
        role="button"
        tabindex="0"
        aria-label={silent ? texts.silence(index + 1) : texts.hop(index + 1, step.length)}
        data-testid={`hop-${index + 1}`}
        on:click={() => jump(index)}
        on:keydown={(event) => onHop(event, index)}
      >
        <rect x={x(step.at)} y={floor + 14} width={x(step.at + step.length) - x(step.at)} height={ground - floor - 14} fill="transparent" />
        <path d={hop(step, left, room.right - (room.right - left) * (1 - 1 / size), ground, leap(step.length))} stroke={color} fill={color} />
      </g>
    {/each}
    {#each hops.slice(1) as step, index}
      <g
        class="landing"
        role="slider"
        tabindex="0"
        aria-label={texts.landing(index + 1)}
        aria-valuemin="0"
        aria-valuemax={size}
        aria-valuenow={step.at}
        data-testid={`landing-${index + 1}`}
        on:pointerdown={(event) => grab(event, index)}
        on:keydown={(event) => onLanding(event, index)}
      >
        <rect x={x(step.at) - 13} y={ground - 15} width="26" height="30" fill="transparent" />
        <circle cx={x(step.at)} cy={ground} r={room.small ? 5.5 : 7} />
      </g>
    {/each}
    {#if local !== null && line.length > 0}<Firefly x={x(local)} y={y(flight(line, local))} />{/if}
  </svg>
  {/if}
  {#if ear === "tap"}
    <TapPad {piece} most={own === null ? 2 : part.span} {room} {ground} onRhythm={(rhythm, span) => receive(dance(notes, rhythm), span)} onClose={close} />
  {:else if ear === "hum"}
    <HumPad {piece} most={own === null ? 2 : part.span} {room} {ground} onTheme={receive} onClose={close} />
  {/if}
</div>
{/if}

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={heard.map(note => sungName(note))} />
  {#if !bare}
    {#if own !== null}
      <div class="field">
        <p>{texts.apart(own + 1)}</p>
        <button on:click={() => onCell(null)}>{texts.backToTheme}</button>
      </div>
    {/if}
    <section class="field">
      <h2>{words.ear.title}</h2>
      <div class="chips">
        {#if canListen()}
          <button class="listen" aria-pressed={ear === "hum"} on:click={() => (ear === "hum" ? close() : open("hum"))} data-testid="hum">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>{words.ear.hum}
          </button>
        {/if}
        <button class="listen" aria-pressed={ear === "tap"} on:click={() => (ear === "tap" ? close() : open("tap"))} data-testid="tap">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 18Q6 6 9.5 18Q12 11 14.5 18Q18 6 21.5 18" /></svg>{words.ear.tap}
        </button>
      </div>
      {#if problem}<p class="notice" role="alert">{problem}</p>{/if}
      {#if caught}
        <p role="status">{words.ear.heard(caught.notes)}</p>
        {#if caught.hummed}<button on:click={harmonize} data-testid="harmonize">{words.ear.chords}</button>{/if}
      {/if}
    </section>

    <section class="field">
      <h2>{texts.rhythm}</h2>
      <div class="rhythms">
        {#each RHYTHMS[meter][part.span] as rhythm}
          <button aria-pressed={lengths(hops) === rhythm.join()} aria-label={texts.rhythmOf(rhythm.filter((each) => each > 0).length)} on:click={() => listen(write(dance(notes, rhythm)), 0, size)}>
            <svg viewBox="0 0 128 34" aria-hidden="true">
              <line x1="0" x2="128" y1="30" y2="30" />
              {#each ahead(rhythm) as each}<path class:silent={each.silent} d={hop(each, 2, 2 + 124 / size, 30, 4 + (each.length / bar) * 19)} />{/each}
            </svg>
          </button>
        {/each}
      </div>
    </section>

    <section class="field">
      <h2>{$names === false || !heard[chosen] ? texts.note(chosen + 1) : texts.chosen(sungName(heard[chosen]))}</h2>
      <div class="chips">
        <button on:click={() => jump(chosenHop)} disabled={chosenHop < 0 || hops[chosenHop].length < 2} data-testid="split">{texts.split}</button>
        <button on:click={() => rewrite(merge(hops, chosenHop), hops[chosenHop].at)} disabled={chosenHop < 0 || chosenHop >= hops.length - 1}>{texts.merge}</button>
        <button on:click={() => rewrite(hush(hops, chosenHop), 0)} disabled={chosenHop < 0 || notes.length < 2}>{texts.hush}</button>
      </div>
    </section>

    {#if own === null}
      <div class="field">
        <div class="segments" role="radiogroup" aria-label={texts.span}>
          {#each [1, 2] as const as span}
            <label><input class="visually-hidden" type="radio" name="span" value={span} checked={part.span === span} on:change={() => setSpan(span)} />{texts.spans[span]}</label>
          {/each}
        </div>
      </div>
    {/if}

    <label class="tick"><input type="checkbox" checked={piece.magnet} on:change={() => edit({ ...piece, magnet: !piece.magnet })} data-testid="magnet" /><span>{texts.magnet} <small>{texts.magnetHint}</small></span></label>
    <label class="tick"><input type="checkbox" checked={piece.blue ?? false} on:change={() => edit({ ...piece, blue: !piece.blue })} data-testid="blue" /><span>{texts.blue} <small>{texts.blueHint}</small></span></label>
  {/if}
  <slot name="bottom" />
</aside>
