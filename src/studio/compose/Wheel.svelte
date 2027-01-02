<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay, tonesAt } from "./notes";
  import { tick } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { tweened } from "svelte/motion";
  import { grooveIn, GROOVES, scatter } from "../../compose/inspire";
  import { LANES, RINGS, type Piece, type Ring, type RingId } from "../../compose/piece";
  import { barOf, beatOf, swung, unswung, weightOf, type Meter } from "../../compose/rhythm";
  import { locale } from "../../ui/i18n";
  import { chordNotes, pitchName, mod } from "../../compose/theory";
  import { togglePart } from "../../compose/tide";
  import { at as point, between, mayDraw, mix, pointerIn, polar, rimIn, RING_HUES, roomIn, smooth, wedge, type Point } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import Lean from "./Lean.svelte";
  import { partOf, sample, type Instrument } from "./listening";
  import type { Edit, Hand, Taste } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let section: number;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  export let bare = false;
  /** The music is there to be heard, not changed. */
  export let locked = false;
  /** The instruments that rest, so that the others are heard better. */
  export let resting: Instrument[] = [];

  const texts = words.wheel;
  const PLAYERS: Instrument[] = [...[...RINGS].reverse(), "melody"];
  const colorOf = (ring: RingId, lightness = 0.78) => `oklch(${lightness} 0.13 ${RING_HUES[ring]})`;

  let width = 0;
  let height = 0;
  let stage: HTMLDivElement;
  /** The ring being written: it opens wide, the others make room. */
  let active: RingId = "low";
  let drag: { finger: number; lane: number | null } | null = null;

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const share = (ring: RingId, open: RingId) => (ring === open ? (ring === "cascade" ? 6 : 4.2) : ring === "cascade" ? 2.4 : 1);
  const shares = tweened(RINGS.map((ring) => share(ring, active)), { duration: still ? 0 : 380, easing: cubicOut });
  $: void shares.set(RINGS.map((ring) => share(ring, active)));

  $: ({ meter, wheel } = piece);
  $: bar = barOf(meter);
  /** Where a step stands on the circle, in turns. When the music swings, the steps come closer two by two. */
  $: turnOf = (step: number) => swung(meter, piece.swing, step) / bar;
  $: room = roomIn(width, height);
  $: center = { x: (room.left + room.right) / 2, y: (room.top + room.bottom) / 2 };
  $: rim = rimIn(room);
  $: heart = rim * 0.07;
  $: unit = (rim - heart) / $shares.reduce((sum, each) => sum + each, 0);
  $: bands = $shares.map((each, index) => {
    const inner = heart + $shares.slice(0, index).reduce((sum, before) => sum + before, 0) * unit;
    return { ring: RINGS[index], inner, outer: inner + each * unit };
  });
  $: bandOf = (ring: RingId) => bands[RINGS.indexOf(ring)];

  /** The middle of a lane, or of the whole band. */
  $: radiusOf = (ring: RingId, lane: number) => {
    const { inner, outer } = bandOf(ring);
    return mix(inner, outer, (lane + 0.5) / LANES[ring]);
  };
  $: seat = (ring: RingId, step: number, lane: number) => polar(radiusOf(ring, lane), turnOf(step), center);
  $: pebbles = (ring: RingId) => wheel[ring].flatMap((lane, step) => (lane === null ? [] : [{ step, lane, ...seat(ring, step, lane) }]));

  /** The figure a ring draws: straight for what strikes, round for what flows. */
  const figure = (ring: RingId, points: Point[]) =>
    ring === "cascade" ? smooth(points, points.length > 2) : points.length > 1 ? `M${points.map(point).join("L")}Z` : "";

  $: measure = Math.floor((at ?? 0) / bar) % piece.sections[section].chords.length;
  $: chord = piece.sections[section].chords[measure];
  $: pitched = $names ? sample(piece, section, measure * bar, (measure + 1) * bar, ["pad", "cascade", "bass"]) : [];
  $: pebbleName = (ring: RingId, step: number) => {
    const time = swung(meter, piece.swing, step);
    const note = pitched.find(n => n.part === partOf(ring) && Math.abs(n.at - time) < 0.001);
    return note ? pitchName(piece, note.midi, locale, chord) : "";
  };
  $: local = at === null ? null : at % bar;
  $: current = tonesAt(pitched, swung(meter, piece.swing, local ?? 0)).filter(n => n.part === partOf(active));
  $: wheelNames = current.length ? current.map(n => pitchName(piece, n.midi, locale, chord)) : chordNotes(piece, chord, locale);
  /** Pebbles shine as the hand passes over them. */
  $: glow = (step: number) => (local === null ? 0 : Math.max(0, 1 - mod(local - step, bar) / 2.2));
  $: count = wheel[active].filter((lane) => lane !== null).length;

  // ─── Writing ───────────────────────────────────────────────────────────

  function lay(ring: Ring, hand?: Hand): Piece {
    const laid = { ...piece, wheel: { ...wheel, [active]: ring } };
    const out = piece.parts.some(({ id, on }) => id === partOf(active) && !on);
    // A part that was left out joins in with its first pebble.
    const next = out && ring.some((lane) => lane !== null) ? togglePart(laid, partOf(active)) : laid;
    edit(next, hand);
    return next;
  }

  async function put(step: number, lane: number | null, hand?: Hand) {
    if (locked || wheel[active][step] === lane) return;
    const next = lay(wheel[active].map((each, index) => (index === step ? lane : each)), hand);
    if (lane === null) return;
    const played = sample(next, section, step, step + 1, [partOf(active)]);
    // Whoever is given something to play wakes up.
    if (resting.includes(active)) {
      toggle(active);
      await tick();
    }
    taste(played);
  }

  function toggle(instrument: Instrument) {
    resting = resting.includes(instrument) ? resting.filter((each) => each !== instrument) : [...resting, instrument];
  }

  function aim(event: PointerEvent): { ring: RingId | null; step: number; lane: number } {
    const { x, y } = pointerIn(event, stage);
    const [dx, dy] = [x - center.x, y - center.y];
    const radius = Math.hypot(dx, dy);
    const band = bands.find(({ inner, outer }) => radius >= inner && radius < outer) ?? (radius < heart ? bands[0] : null);
    const open = bandOf(active);
    return {
      ring: band?.ring ?? null,
      step: mod(Math.round(unswung(meter, piece.swing, (Math.atan2(dx, -dy) / 2 / Math.PI) * bar)), bar),
      lane: between(Math.floor(((radius - open.inner) / (open.outer - open.inner)) * LANES[active]), 0, LANES[active] - 1)
    };
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag)) return;
    const { ring, step, lane } = aim(event);
    if (!ring) return;
    if (ring !== active) {
      active = ring;
      return;
    }
    stage.setPointerCapture(event.pointerId);
    const taken = wheel[active][step];
    drag = { finger: event.pointerId, lane: taken === lane ? null : lane };
    put(step, drag.lane, drag);
  }

  /** A hand that stays down goes on laying pebbles, or picking them up. */
  function pull(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const { step, lane } = aim(event);
    if (drag.lane !== null && LANES[active] > 2) drag.lane = lane;
    put(step, drag.lane, drag);
  }

  function release(event: PointerEvent) {
    if (drag?.finger === event.pointerId) drag = null;
  }

  function onStep(event: KeyboardEvent, step: number) {
    const lane = wheel[active][step];
    const turn = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const rise = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (turn) stage.querySelector<SVGElement>(`[data-step="${mod(step + turn, bar)}"]`)?.focus();
    else if (rise) put(step, between((lane ?? 0) + (lane === null ? 0 : rise), 0, LANES[active] - 1), `${active} ${step}`);
    else if (event.key === "Enter" || event.key === " ") put(step, lane === null ? Math.min(1, LANES[active] - 1) : null);
    else return;
    event.preventDefault();
  }

  function spin(by: number) {
    lay(wheel[active].map((_, step) => wheel[active][mod(step - by, bar)]));
  }

  /** A groove in miniature: its drums, seen as the figures they draw. */
  function miniature(meter: Meter, id: (typeof GROOVES)[number]) {
    const wheel = grooveIn(meter, id);
    return (["low", "bright", "grain"] as const).map((ring, index) => {
      const points = wheel[ring].flatMap((lane, step) => (lane === null ? [] : [polar(8 + index * 6, step / wheel[ring].length)]));
      return { ring, path: figure(ring, points), points };
    });
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="stage wheel" bind:this={stage} bind:clientWidth={width} bind:clientHeight={height} on:pointerdown={press} on:pointermove={pull} on:pointerup={release} on:pointercancel={release}>
  {#if width && height}
    <svg class="drawing" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <radialGradient id="wheel-pond"><stop offset="0" stop-color="#2a2f74" /><stop offset="0.75" stop-color="#141c4e" /><stop offset="1" stop-color="#0c1338" /></radialGradient>
      </defs>
      <circle cx={center.x} cy={center.y} r={rim} fill="url(#wheel-pond)" />
      {#if local !== null}<path class="wake" d={wedge(heart, rim, turnOf(local) - 0.07, turnOf(local), center)} />{/if}

      {#each bands as { ring, inner, outer }}
        <circle class="track" class:active={ring === active} cx={center.x} cy={center.y} r={(inner + outer) / 2} stroke={colorOf(ring)} stroke-width={Math.max(0, outer - inner - 2)} />
      {/each}
      {#each { length: bar } as _, step}
        {@const weight = weightOf(meter, step)}
        {@const [from, to] = [polar(heart, turnOf(step), center), polar(rim, turnOf(step), center)]}
        {#if weight >= 0.5}<line class="spoke" x1={from.x} y1={from.y} x2={to.x} y2={to.y} opacity={weight * 0.35} />{/if}
        {#if step % beatOf(meter) === 0}
          {@const label = polar(rim + (room.small ? -9 : 15), step / bar, center)}
          {#if !room.small}<text class="edge" x={label.x} y={label.y + 5} text-anchor="middle">{step / beatOf(meter) + 1}</text>{/if}
        {/if}
      {/each}

      {#each bands as { ring } (ring)}
        <path class="figure-line" class:active={ring === active} class:resting={resting.includes(ring)} d={figure(ring, pebbles(ring))} stroke={colorOf(ring)} fill={colorOf(ring)} />
      {/each}

      {#each { length: bar } as _, step}
        {#each { length: LANES[active] } as _, lane}
          {@const { x, y } = seat(active, step, lane)}
          <circle class="hole" cx={x} cy={y} r={LANES[active] > 4 ? 1.8 : 2.6} />
        {/each}
      {/each}

      {#each bands as { ring, inner, outer } (ring)}
        {@const size = ring === active ? between((outer - inner) / LANES[ring] / 2.6, 6, 15) : between((outer - inner) * 0.24, 2.6, 7)}
        {@const rests = resting.includes(ring)}
        {#each pebbles(ring) as { step, lane, x, y } (step)}
          {@const shine = rests ? 0 : glow(step)}
          <circle class="pebble" class:resting={rests} cx={x} cy={y} r={size * (LANES[ring] === 2 && lane === 0 ? 0.68 : 1) * (1 + shine * 0.5)} fill={colorOf(ring, 0.78 + shine * 0.2)} />
          {#if $names && (ring === "bass" || ring === "cascade") && (ring === active || (!room.small && rim > 180))}
            <text class="note-tag" class:lit={shine > 0} x={x} y={y + 4} text-anchor="middle">{pebbleName(ring, step)}</text>
          {/if}
        {/each}
      {/each}

      {#each { length: bar } as _, step (step)}
        {@const lane = wheel[active][step]}
        {@const { x, y } = seat(active, step, lane ?? (LANES[active] - 1) / 2)}
        <g
          class="grip"
          role="checkbox"
          tabindex={step === 0 ? 0 : -1}
          aria-checked={lane !== null}
          aria-label={texts.step(texts.rings[active], step + 1)}
          data-step={step}
          data-testid={`step-${step + 1}`}
          on:keydown={(event) => onStep(event, step)}
        ><circle cx={x} cy={y} r="13" /></g>
      {/each}
      {#if local !== null}
        {@const hand = polar(rim, turnOf(local), center)}
        {@const root = polar(heart, turnOf(local), center)}
        <line class="hand" x1={root.x} y1={root.y} x2={hand.x} y2={hand.y} />
        <Firefly x={hand.x} y={hand.y} size={room.small ? 4 : 5} />
      {/if}
    </svg>
  {/if}
</div>

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={wheelNames} />
  <section class="field">
    <h2>{texts.rings[active]} <small>{texts.pebbles(count)}</small></h2>
    {#if bare}
      <!-- In a lesson, any of them can rest. In the composer, the tide says who plays. -->
      <ul class="players">
        {#each PLAYERS as player}
          {@const name = player === "melody" ? words.tide.parts.melody : texts.rings[player]}
          {@const rests = resting.includes(player)}
          <li class:active={player === active} class:resting={rests} style={player === "melody" ? "" : `--hue-color: ${colorOf(player)}`}>
            {#if player === "melody"}
              <label for="sound-melody"><i class="dot"></i>{name}</label>
            {:else}
              <button aria-pressed={player === active} on:click={() => (active = player)} data-testid={`ring-${player}`}><i class="dot"></i>{name}</button>
            {/if}
            <button class="round" id={`sound-${player}`} aria-pressed={!rests} aria-label={texts.sound(name)} title={texts.sound(name)} on:click={() => toggle(player)} data-testid={`sound-${player}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.7v4.6h3l4.3 3.6V6.1L7.5 9.7Z" /><path fill="none" d={rests ? "m16 9.7 4.6 4.6m0-4.6L16 14.3" : "M15.6 9.2a4 4 0 0 1 0 5.6M18.2 6.6a7.6 7.6 0 0 1 0 10.8"} /></svg>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="chips">
        {#each [...RINGS].reverse() as ring}
          <button aria-pressed={ring === active} style={`--hue-color: ${colorOf(ring)}`} on:click={() => (active = ring)} data-testid={`ring-${ring}`}><i class="dot"></i>{texts.rings[ring]}</button>
        {/each}
      </div>
    {/if}
    <p class="aside">{texts.lanes[active]}</p>
  </section>

  {#if !bare}
    <div class="field">
      <label class="field">
        <span class="legend">{texts.spread}</span>
        <input type="range" min="0" max={bar} step="1" value={count} style={`--played: ${(count / bar) * 100}%`} aria-valuetext={texts.pebbles(count)} on:input={(event) => lay(scatter(active, Number(event.currentTarget.value), meter), event.currentTarget)} data-testid="spread" />
      </label>
      <div class="pair">
        <button on:click={() => spin(-1)} disabled={count === 0} aria-label={texts.spinBack}>↺ {texts.spin}</button>
        <button on:click={() => spin(1)} disabled={count === 0} aria-label={texts.spinOn}>{texts.spin} ↻</button>
      </div>
    </div>

    <Lean {piece} {edit} />

    <section class="field">
      <h2>{texts.grooves}</h2>
      <div class="grooves">
        {#each GROOVES as id}
          <button aria-pressed={JSON.stringify(grooveIn(meter, id)) === JSON.stringify(wheel)} on:click={() => edit({ ...piece, wheel: grooveIn(meter, id) })} data-testid={`groove-${id}`}>
            <svg viewBox="-24 -24 48 48" aria-hidden="true">
              {#each miniature(meter, id) as { ring, path, points }}
                <path d={path} stroke={colorOf(ring)} />
                {#each points as { x, y }}<circle cx={x} cy={y} r="1.6" fill={colorOf(ring)} />{/each}
              {/each}
            </svg>
            {texts.groove[id]}
          </button>
        {/each}
      </div>
    </section>
  {/if}
  <slot name="bottom" />
</aside>
