<script lang="ts">
  import { createSeededRandom } from "../../generation/random";
  import { FASTEST, setMeter, setMode, SLOWEST, type Piece } from "../../compose/piece";
  import { barOf, beatOf, METERS, type Meter } from "../../compose/rhythm";
  import { climb, mod, MODES, scaleOf, STEPS, stepName, type Mode } from "../../compose/theory";
  import { homeOf } from "../../compose/voices";
  import { locale } from "../../ui/i18n";
  import { between, mayDraw, mix, pointerIn, roomIn, tint, type Point } from "./drawing";
  import { sample } from "./listening";
  import type { Edit, Taste } from "./tool";
  import { words } from "./words";

  export let piece: Piece;
  export let section: number;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  /** Only the drawing, without the controls that repeat it. */
  export let bare = false;

  const texts = words.light;
  const SKIES: Record<Mode, { top: string; middle: string; low: string; sun: string; sea: string; stars: number }> = {
    lydian: { top: "#4f74dd", middle: "#a9b4f6", low: "#ffe6d6", sun: "#fffbe6", sea: "#5d8fd8", stars: 0 },
    major: { top: "#2a7fd0", middle: "#7cc4ec", low: "#fff0b8", sun: "#ffe98a", sea: "#2f8fc4", stars: 0 },
    mixolydian: { top: "#3b649f", middle: "#d9a06a", low: "#ffd27e", sun: "#ffc650", sea: "#3f6f97", stars: 0 },
    dorian: { top: "#353a80", middle: "#96609b", low: "#f8a07c", sun: "#ff9d6c", sea: "#43427f", stars: 0.35 },
    minor: { top: "#141b4a", middle: "#393672", low: "#b05f7c", sun: "#ff8468", sea: "#22265c", stars: 0.75 },
    phrygian: { top: "#05061a", middle: "#1a1034", low: "#4d1733", sun: "#a3263f", sea: "#0e0c26", stars: 1 }
  };
  /** Tonics in the order of the circle of fifths, so that neighbours share their light and their hue. */
  const TONICS = Array.from({ length: 12 }, (_, fifths) => (fifths * 7) % 12);

  const random = createSeededRandom(7);
  const stars = Array.from({ length: 90 }, () => ({ x: random(), y: random() ** 1.4, size: 0.6 + random() * 1.5 }));

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  /** The sun follows the hand, but the piece only knows the seat nearest to it. */
  let drag: { finger: number; from: Piece; sun: Point } | null = null;
  /** The scale before the last change of light, to show the note that moved. */
  let before: Mode = piece.mode;
  let shown: Mode = piece.mode;

  $: ({ mode, tempo, meter, tonic } = piece);
  $: if (mode !== shown) [before, shown] = [shown, mode];
  $: sky = SKIES[mode];
  $: room = roomIn(width, height);
  $: horizon = height * 0.69;
  $: ceiling = room.top + 26;
  /** From the brightest mode, high in the sky, to the darkest, under the sea. */
  $: heights = MODES.map((_, index) => (index < 5 ? mix(ceiling, horizon, index / 4) : Math.min(horizon + (horizon - ceiling) / 4, room.bottom - 8)));
  $: [west, east] = [room.left + (room.small ? 96 : 150), room.right - 40];
  $: seat = { x: mix(west, east, (tempo - SLOWEST) / (FASTEST - SLOWEST)), y: heights[MODES.indexOf(mode)] };
  $: sun = drag?.sun ?? seat;
  $: size = room.small ? 22 : 34;

  $: beat = beatOf(meter);
  $: beats = barOf(meter) / (meter === "6/8" ? 2 : beat);
  $: moment = at ?? 0;
  /** 1 on each beat, then fading until the next. */
  $: pulse = at === null ? 0 : (1 - (at % beat) / beat) ** 2;
  $: struck = at === null ? -1 : Math.floor((at % barOf(meter)) / (barOf(meter) / beats));

  $: notes = Array.from({ length: STEPS + 1 }, (_, step) => {
    const semitones = climb(scaleOf(mode), step);
    return { step, semitones, name: stepName(piece, step, locale), moved: semitones !== climb(scaleOf(before), step), color: tint(mod(tonic + semitones, 12)) };
  });
  $: moves = notes.filter(({ moved, step }) => moved && step < STEPS).map(({ step, name }) => texts.became(stepName({ tonic, mode: before }, step, locale), name));

  $: wave = (y: number, swell: number, length: number) => {
    const count = Math.ceil(width / length) + 2;
    return `M${-length} ${y}q${length / 4} ${-swell} ${length / 2} 0${`t${length / 2} 0`.repeat(count * 2 - 1)}`;
  };

  function hear(next: Piece) {
    taste(sample(next, section, 0, barOf(next.meter), ["pad", "bass", "melody"]));
  }

  /** The same piece in another light, heard at once. */
  function inLight(next: Mode, from = piece): Piece {
    const changed = setMode(from, next);
    if (next !== mode) hear(changed);
    return changed;
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag)) return;
    stage.setPointerCapture(event.pointerId);
    drag = { finger: event.pointerId, from: piece, sun };
    pull(event);
  }

  function pull(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const { x, y } = pointerIn(event, stage);
    drag.sun = { x: between(x, west, east), y: between(y, heights[0], heights[5]) };
    const nearest = heights.reduce((best, each, index) => (Math.abs(each - drag!.sun.y) < Math.abs(heights[best] - drag!.sun.y) ? index : best), 0);
    const pace = Math.round(mix(SLOWEST, FASTEST, (drag.sun.x - west) / (east - west)) / 2) * 2;
    if (MODES[nearest] === mode && pace === tempo) return;
    // Always from the piece as it was when the hand came down: crossing a light leaves no trace.
    edit({ ...inLight(MODES[nearest], drag.from), tempo: pace }, drag);
  }

  function release(event: PointerEvent) {
    if (drag?.finger === event.pointerId) drag = null;
  }

  function steer(event: KeyboardEvent) {
    const sink = { ArrowUp: -1, ArrowDown: 1 }[event.key] ?? 0;
    const hurry = { ArrowLeft: -2, ArrowRight: 2 }[event.key] ?? 0;
    if (!sink && !hurry) return;
    event.preventDefault();
    const next = MODES[between(MODES.indexOf(mode) + sink, 0, MODES.length - 1)];
    edit({ ...inLight(next), tempo: between(tempo + hurry, SLOWEST, FASTEST) }, "sun");
  }

  function ring(semitones: number) {
    const melody = piece.parts.find(({ id }) => id === "melody")!;
    const midi = homeOf(melody.voice) + mod(tonic - homeOf(melody.voice), 12) + semitones;
    taste([{ part: "melody", at: 0, length: beat * 1.5, midi, velocity: 0.75, nudge: 0 }]);
  }

  const paceOf = (tempo: number) => texts.paces[tempo < 72 ? 0 : tempo < 100 ? 1 : tempo < 128 ? 2 : 3];

  /** A meter is a figure whose corners are its beats. */
  const FIGURES: Record<Meter, Point[]> = {
    "4/4": [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([x, y]) => ({ x, y })),
    "3/4": [[0, -11], [10.5, 7.5], [-10.5, 7.5]].map(([x, y]) => ({ x, y })),
    "6/8": [[-6, 0], [-14, -7], [-14, 7], [6, 0], [14, -7], [14, 7]].map(([x, y]) => ({ x, y }))
  };
  const sidesOf = (meter: Meter) => {
    const lobes = meter === "6/8" ? [FIGURES[meter].slice(0, 3), FIGURES[meter].slice(3)] : [FIGURES[meter]];
    return lobes.map((lobe) => `M${lobe.map(({ x, y }) => `${x} ${y}`).join("L")}Z`).join("");
  };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="stage sky"
  bind:this={stage}
  bind:clientWidth={width}
  bind:clientHeight={height}
  on:pointerdown={press}
  on:pointermove={pull}
  on:pointerup={release}
  on:pointercancel={release}
>
  <svg class="drawing" viewBox={`0 0 ${width} ${height}`} style={`--top: ${sky.top}; --middle: ${sky.middle}; --low: ${sky.low}; --sun: ${sky.sun}; --sea: ${sky.sea}`}>
    <defs>
      <linearGradient id="sky-air" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="top" /><stop offset="0.45" class="middle" /><stop offset="0.72" class="low" />
      </linearGradient>
      <linearGradient id="sky-sea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="sea" /><stop offset="1" stop-color="#0b1230" />
      </linearGradient>
      <radialGradient id="sky-glow"><stop offset="0" class="sun" stop-opacity="0.75" /><stop offset="1" class="sun" stop-opacity="0" /></radialGradient>
    </defs>
    <rect {width} {height} fill="url(#sky-air)" />

    <g class="stars" opacity={sky.stars}>
      {#each stars as { x, y, size }}<circle cx={x * width} cy={y * horizon} r={size} />{/each}
    </g>

    {#if !drag || sun.y < horizon + size}
      <g class="sun-body" class:held={drag} style={`transform: translate(${sun.x}px, ${sun.y}px)`}>
        <circle r={size * (3.4 + pulse * 0.6)} fill="url(#sky-glow)" />
      </g>
    {/if}
    <g class="sun-body" class:held={drag} style={`transform: translate(${sun.x}px, ${sun.y}px)`}>
      <circle class="disc" r={size * (1 + pulse * 0.09)} />
      {#each { length: beats } as _, index}
        {@const turn = (index / beats) * 2 * Math.PI}
        {@const strong = index === 0 || (meter === "6/8" && index === beats / 2)}
        <circle class="beat" class:struck={index === struck} cx={Math.sin(turn) * size * 1.62} cy={-Math.cos(turn) * size * 1.62} r={(strong ? 4.6 : 3) * (index === struck ? 1.7 : 1)} />
      {/each}
    </g>

    <rect class="sea-body" y={horizon} {width} height={Math.max(0, height - horizon)} fill="url(#sky-sea)" />
    <g class="sun-body" class:held={drag} style={`transform: translate(${sun.x}px, ${horizon}px)`}>
      {#each [0.9, 0.7, 0.85, 0.5, 0.62, 0.36] as share, index}
        <rect class="glint" x={-size * share * (1.3 + index * 0.12)} y={7 + index * 11} width={size * share * 2 * (1.3 + index * 0.12)} height="3" rx="1.5" opacity={(0.75 - index * 0.1) * (mode === "phrygian" ? 0.35 : 1)} />
      {/each}
    </g>
    {#each [[6, 5, 150], [26, 7, 210], [54, 9, 290], [92, 11, 380]] as [depth, swell, length], index}
      <path class="wave" d={wave(horizon + depth, swell, length)} style={`transform: translateX(${((moment / beat / (index + 2)) % 1) * length}px)`} opacity={0.5 - index * 0.09} />
    {/each}

    {#each MODES as id, index}
      <g class="light-name" class:active={id === mode} transform={`translate(${room.left} ${heights[index]})`}>
        <circle r="3.5" cx="3.5" cy="-5" />
        <text x="14">{texts.modes[id][0]}</text>
      </g>
    {/each}
    <text class="edge" x={west} y={room.bottom - 2}>{texts.slow}</text>
    <text class="edge" x={east} y={room.bottom - 2} text-anchor="end">{texts.fast}</text>

    <g
      class="grip"
      role="slider"
      tabindex="0"
      aria-label={texts.sun}
      aria-valuemin="0"
      aria-valuemax={MODES.length - 1}
      aria-valuenow={MODES.length - 1 - MODES.indexOf(mode)}
      aria-valuetext={`${texts.modes[mode][0]}, ${texts.beats(tempo)}`}
      data-testid="sun"
      on:keydown={steer}
    >
      <circle cx={sun.x} cy={sun.y} r={size * 1.9} />
    </g>
  </svg>
</div>

<aside class="panel">
  <slot name="top" />
  {#if !bare}
    <fieldset class="field">
      <legend>{texts.mode}</legend>
      <div class="lights">
        {#each MODES as id}
          <label style={`background: linear-gradient(${SKIES[id].top}, ${SKIES[id].middle} 55%, ${SKIES[id].low})`}>
            <input class="visually-hidden" type="radio" name="mode" value={id} checked={id === mode} on:change={() => edit(inLight(id))} data-testid={`mode-${id}`} />
            <span>{texts.modes[id][0]}</span>
          </label>
        {/each}
      </div>
    </fieldset>

    <section class="field" aria-label={texts.scale}>
      <h2>{texts.scale} <small>{texts.modes[mode][1]}</small></h2>
      <div class="ladder">
        {#each notes as { step, semitones, name, moved, color } (step)}
          <button class:moved style={`left: ${(semitones / 12) * 100}%; --hue-color: ${color}`} on:click={() => ring(semitones)}>{name}</button>
        {/each}
      </div>
      <p class="aside" role="status">{moves.length ? `${moves.join(", ")}.` : texts.same}</p>
    </section>

    <label class="field">
      <span class="legend">{texts.tempo} <small>{paceOf(tempo)}, {tempo}</small></span>
      <input type="range" min={SLOWEST} max={FASTEST} step="2" value={tempo} style={`--played: ${((tempo - SLOWEST) / (FASTEST - SLOWEST)) * 100}%`} aria-valuetext={texts.beats(tempo)} on:input={(event) => edit({ ...piece, tempo: Number(event.currentTarget.value) }, event.currentTarget)} data-testid="tempo" />
    </label>

    <fieldset class="field">
      <legend>{texts.meter}</legend>
      <div class="figures">
        {#each METERS as id}
          <label>
            <input class="visually-hidden" type="radio" name="meter" value={id} checked={id === meter} on:change={() => edit(setMeter(piece, id))} data-testid={`meter-${id[0]}`} />
            <svg class="figure" viewBox="-18 -15 36 30" aria-hidden="true">
              <path d={sidesOf(id)} />
              {#each FIGURES[id] as { x, y }, index}<circle cx={x} cy={y} r={id === meter && index === struck ? 4.2 : index === 0 ? 3 : 2.2} />{/each}
            </svg>
            <span>{texts.meters[id][0]} <small>{texts.meters[id][1]}</small></span>
          </label>
        {/each}
      </div>
    </fieldset>

    <fieldset class="field">
      <legend>{texts.home}</legend>
      <div class="tonics">
        {#each TONICS as id}
          <label style={`--hue-color: ${tint(id)}`}>
            <input class="visually-hidden" type="radio" name="tonic" value={id} checked={id === tonic} on:change={() => { hear({ ...piece, tonic: id }); edit({ ...piece, tonic: id }); }} />
            {stepName({ tonic: id, mode }, 0, locale)}
          </label>
        {/each}
      </div>
    </fieldset>
  {/if}
  <slot name="bottom" />
</aside>
