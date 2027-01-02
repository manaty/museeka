<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay } from "./notes";
  import { STORIES, tell } from "../../compose/inspire";
  import { melodyOf, turned } from "../../compose/melody";
  import { cellSize, editSection, type Cell, type Piece } from "../../compose/piece";
  import { barOf, beatOf } from "../../compose/rhythm";
  import { locale } from "../../ui/i18n";
  import { pitchName, mod } from "../../compose/theory";
  import { within, type ThemeNote } from "../../compose/theme";
  import { createSeededRandom } from "../../generation/random";
  import { between, mayDraw, mix, pointerIn, rays, roomIn, smooth, tint } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { flight, noteAt } from "./flight";
  import { sample } from "./listening";
  import { describe } from "./telling";
  import type { Edit, Hand, Taste } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let section: number;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  export let onCell: (cell: number | null) => void = () => {};
  export let bare = false;
  export let alone = false;
  export let locked = false;
  /** The land is the drawing: only the controls show. */
  export let landed = false;
  export let chosen = 0;

  const texts = words.stars;
  const random = createSeededRandom(21);
  const dust = Array.from({ length: 140 }, () => ({ x: random(), y: random(), size: 0.4 + random() * 1.1 }));

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  let drag: { finger: number; index: number; y: number; from: Piece } | null = null;

  $: ({ meter, tonic } = piece);
  $: part = piece.sections[section];
  $: size = cellSize(piece, part);
  $: bar = barOf(meter);
  $: melody = melodyOf(piece, part);
  $: if (chosen >= part.path.length) chosen = 0;

  $: room = roomIn(width, height);
  $: columns = part.path.length > 4 ? 4 : Math.min(2, part.path.length);
  $: rows = Math.ceil(part.path.length / columns);
  $: frame = { width: (room.right - room.left) / columns, height: (room.bottom - room.top) / rows };

  /** One scale of heights for the whole sky: a figure raised in one corner is raised for real. */
  $: steps = [...melody, ...part.theme].map(({ step }) => step);
  $: [low, high] = [Math.min(0, ...steps), Math.max(4, ...steps)];

  type Figure = { cell: Cell; left: number; top: number; notes: Array<ThemeNote & { semitones: number }>; moved: boolean };
  $: figures = part.path.map((cell, index): Figure => ({
    cell,
    left: room.left + (index % columns) * frame.width,
    top: room.top + Math.floor(index / columns) * frame.height,
    notes: melody.filter((note) => note.cell === index).map((note) => ({ ...note, at: note.at - index * size })),
    moved: Boolean(cell.shift || cell.mirror || cell.backward || cell.own || cell.rest || cell.ending)
  }));
  $: sungName = (note: Figure["notes"][number], index: number) =>
    pitchName(piece, tonic + note.semitones, locale, part.chords[Math.floor((index * size + note.at) / bar)]);
  $: inner = { x: room.small ? 12 : 30, top: room.small ? 12 : 26, bottom: room.small ? 24 : 44 };
  $: x = (figure: Figure, step: number) => mix(figure.left + inner.x, figure.left + frame.width - inner.x, step / size);
  $: y = (figure: Figure, step: number) => mix(figure.top + frame.height - inner.bottom, figure.top + inner.top, (step - low) / Math.max(1, high - low));
  $: trace = (figure: Figure, notes: ThemeNote[]) => smooth(notes.map(({ at, step }) => ({ x: x(figure, at), y: y(figure, step) })));
  /** At seven pixels a letter, a description that would run into the next figure is left out. */
  $: caption = (index: number, about: string) => (`${index}. ${about}`.length * 7 < frame.width - inner.x ? `${index}. ${about}` : index);
  $: star = (length: number) => (room.small ? 0.62 : 1) * (6 + 5 * Math.sqrt(length / beatOf(meter)));

  $: turn = at === null ? -1 : Math.floor(at / size);
  $: local = at === null ? 0 : at % size;

  function change(index: number, next: Partial<Cell>, hand?: Hand, from = piece) {
    const changed = editSection(from, section, ({ path }) => ({ path: path.map((each, at) => (at === index ? { ...each, ...next } : each)) }));
    taste(sample(changed, section, index * size, (index + 1) * size, ["melody", "pad"]));
    edit(changed, hand);
  }

  const raise = (by: number, hand?: Hand) => change(chosen, { shift: between(part.path[chosen].shift + by, -7, 7) }, hand);

  function press(event: PointerEvent, index: number) {
    if (!mayDraw(event, drag)) return;
    stage.setPointerCapture(event.pointerId);
    chosen = index;
    drag = { finger: event.pointerId, index, y: pointerIn(event, stage).y, from: piece };
  }

  function pull(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const step = (frame.height - inner.top - inner.bottom) / Math.max(1, high - low);
    const was = drag.from.sections[section].path[drag.index].shift;
    const shift = between(was + Math.round((drag.y - pointerIn(event, stage).y) / Math.max(9, step)), -7, 7);
    if (shift !== part.path[drag.index].shift) change(drag.index, { shift }, drag, drag.from);
  }

  function release(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    // A figure that did not move was only touched, to be heard.
    if (drag.from === piece) taste(sample(piece, section, drag.index * size, (drag.index + 1) * size, ["melody", "pad"]));
    drag = null;
  }

  function onKey(event: KeyboardEvent, index: number) {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!by && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    chosen = index;
    if (by) raise(by, `star ${index}`);
  }

  function writeApart() {
    const cell = part.path[chosen];
    if (cell.own) return change(chosen, { own: undefined });
    const own = turned(part, cell, size).map((note) => ({ ...note, step: within(note.step) }));
    change(chosen, { shift: 0, mirror: undefined, backward: undefined, rest: undefined, own: own.length ? own : part.theme });
    onCell(chosen);
  }

  $: cell = part.path[chosen];
  /** Writing apart leads to the drawing of the theme, where a lesson does not go. */
  $: turns = [
    { id: "up", on: false, act: () => raise(1), off: cell.shift >= 7 },
    { id: "down", on: false, act: () => raise(-1), off: cell.shift <= -7 },
    { id: "mirror", on: Boolean(cell.mirror), act: () => change(chosen, { mirror: !cell.mirror || undefined }) },
    { id: "backward", on: Boolean(cell.backward), act: () => change(chosen, { backward: !cell.backward || undefined }) },
    { id: "question", on: cell.ending === "question", act: () => change(chosen, { ending: cell.ending === "question" ? undefined : "question" }) },
    { id: "answer", on: cell.ending === "answer", act: () => change(chosen, { ending: cell.ending === "answer" ? undefined : "answer" }) },
    { id: "rest", on: Boolean(cell.rest), act: () => change(chosen, { rest: !cell.rest || undefined }) },
    ...(bare ? [] : [{ id: "own", on: Boolean(cell.own), act: writeApart } as const])
  ] as const satisfies Array<{ id: keyof typeof texts.turns; on: boolean; act: () => void; off?: boolean }>;

  const GLYPHS: Record<keyof typeof texts.turns, string> = {
    up: "M12 20V5M6 11l6-6 6 6",
    down: "M12 4v15M6 13l6 6 6-6",
    mirror: "M3 12h18M5 9l5-5 4 3 5-3M5 15l5 5 4-3 5 3",
    backward: "M12 3v18M9 7l-6 5 6 5M15 7l6 5-6 5",
    question: "M4 18c3 0 4-3 6-6s4-5 7-4 2 5-1 6M16 20h.01",
    answer: "M4 6c3 0 4 3 6 6s3 7 6 7M11 21v-1h9v1",
    rest: "M19 14A8 8 0 1 1 10 5a6.5 6.5 0 0 0 9 9Z",
    own: "M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3"
  };

  /** A story in miniature: the same little hill, moved as each star moves the theme. */
  function miniature(cells: Cell[]): string {
    return cells
      .map(({ shift, mirror, backward, ending, rest }, index) => {
        if (rest) return "";
        const base = [0, 2, 3, 1].map((step) => (mirror ? 3 - step : step));
        const steps = backward ? [...base].reverse() : base;
        if (ending) steps[3] = ending === "answer" ? -shift : 4;
        return `M${steps.map((step, at) => `${index * 32 + 4 + at * 7} ${27 - (step + shift) * 4}`).join("L")}`;
      })
      .join("");
  }
</script>

{#if !landed}
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="stage stars" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} on:pointermove={pull} on:pointerup={release} on:pointercancel={release}>
  {#if width && height}
    <svg class="drawing" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <radialGradient id="stars-sky" cx="0.5" cy="0.35" r="0.9"><stop offset="0" stop-color="#2b2768" /><stop offset="0.5" stop-color="#141a4a" /><stop offset="1" stop-color="#090e28" /></radialGradient>
      </defs>
      <rect {width} {height} fill="url(#stars-sky)" />
      {#each dust as { x, y, size }}<circle class="dust" cx={x * width} cy={y * height} r={size} />{/each}

      {#each figures as figure, index}
        {@const next = figures[index + 1]}
        {@const last = figure.notes[figure.notes.length - 1]}
        {#if next && last && next.notes.length && index % columns < columns - 1}
          <path class="bridge" d={`M${x(figure, last.at)} ${y(figure, last.step)}L${x(next, next.notes[0].at)} ${y(next, next.notes[0].step)}`} />
        {/if}
      {/each}

      {#each figures as figure, index}
        {@const singing = turn === index ? noteAt(figure.notes, local) : -1}
        <g
          class="figure-cell"
          class:chosen={index === chosen}
          class:singing={turn === index}
          role="button"
          tabindex="0"
          aria-label={texts.cell(index + 1, describe(figure.cell))}
          aria-current={index === chosen ? "true" : undefined}
          data-testid={`star-${index + 1}`}
          on:pointerdown={(event) => press(event, index)}
          on:keydown={(event) => onKey(event, index)}
        >
          <rect class="patch" x={figure.left + 4} y={figure.top + 4} width={frame.width - 8} height={frame.height - 8} rx="20" />
          <line class="shoreline" x1={figure.left + inner.x} x2={figure.left + frame.width - inner.x} y1={y(figure, 0)} y2={y(figure, 0)} />
          {#if figure.moved}<path class="ghost" d={trace(figure, part.theme)} />{/if}
          <path class="thread" d={trace(figure, figure.notes)} />
          {#each figure.notes as note, each}
            {@const lit = singing === each && local < note.at + note.length}
            <g transform={`translate(${x(figure, note.at)} ${y(figure, note.step)}) scale(${lit ? 1.5 : 1})`} fill={tint(mod(tonic + note.semitones, 12), 0.86, 0.12)}>
              <path d={rays(star(note.length))} />
              <circle r={star(note.length) * 0.32} />
            </g>
            {#if $names && (lit || (frame.height >= 102 && x(figure, figure.notes[each+1]?.at ?? size) - x(figure, note.at) >= 8 * sungName(note,index).length + 4))}
              <text class="note-tag" class:lit text-anchor="middle" x={x(figure, note.at)} y={Math.max(figure.top + 14, y(figure, note.step) - 15)}>{sungName(note, index)}</text>
            {/if}
          {/each}
          {#if figure.cell.ending && figure.notes.length}
            {@const last = figure.notes[figure.notes.length - 1]}
            {#if figure.cell.ending === "question"}
              <text class="mark" x={x(figure, last.at) + (room.small ? 12 : 22)} y={y(figure, last.step) - 5}>?</text>
            {:else}
              <path class="mark" d="M-7 0V-7L0-13 7-7V0Z" transform={`translate(${x(figure, last.at) + (room.small ? 14 : 26)} ${y(figure, last.step) + 3})`} />
            {/if}
          {/if}
          <text class="edge" x={figure.left + inner.x} y={figure.top + frame.height - (room.small ? 9 : 16)}>{caption(index + 1, describe(figure.cell))}</text>
        </g>
      {/each}
      {#if turn >= 0 && figures[turn]?.notes.length}
        <Firefly x={x(figures[turn], local)} y={y(figures[turn], flight(figures[turn].notes, local))} size={room.small ? 3.5 : 5} />
      {/if}
    </svg>
  {/if}
</div>
{/if}

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={(figures[turn < 0 ? chosen : turn]?.notes ?? []).map(note => sungName(note, turn < 0 ? chosen : turn))} />
  {#if !alone}
    <section class="field">
      <h2>{texts.cellName(chosen + 1)} <small>{describe(cell)}</small></h2>
      <div class="turns">
        {#each turns as { id, on, act, ...rest }}
          <button aria-pressed={id === "up" || id === "down" ? undefined : on} disabled={locked || ("off" in rest && rest.off)} on:click={act} data-testid={`turn-${id}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPHS[id]} /></svg>
            {id === "own" && on ? texts.follow : texts.turns[id]}
          </button>
        {/each}
      </div>
      {#if cell.own && !locked && !bare}<button class="link" on:click={() => onCell(chosen)}>{texts.edit}</button>{/if}
    </section>
  {/if}

  {#if !bare}
    <section class="field">
      <h2>{texts.stories}</h2>
      <div class="stories">
        {#each STORIES as story}
          {@const path = tell(story, part.path.length)}
          <button aria-pressed={JSON.stringify(path) === JSON.stringify(part.path)} on:click={() => edit(editSection(piece, section, () => ({ path })))} data-testid={`story-${story}`}>
            <svg viewBox="0 0 128 32" aria-hidden="true"><path d={miniature(tell(story, 4))} /></svg>
            {texts.story[story]}
          </button>
        {/each}
      </div>
    </section>
  {/if}
  <slot name="bottom" />
</aside>
