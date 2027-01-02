<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay } from "./notes";
  import { follow } from "../../compose/inspire";
  import { journeysIn, tensionOf } from "../../compose/journeys";
  import { editSection, type Piece } from "../../compose/piece";
  import { barOf } from "../../compose/rhythm";
  import { chordNotes, chordName, colorsOf, natural, rootOf, type Chord, type ChordColor } from "../../compose/theory";
  import { locale } from "../../ui/i18n";
  import { coastOf, currentsFrom, nameOf, spotsIn, wayBetween, type Spot } from "./chart";
  import { mix, polar, roomIn, smooth, tint } from "./drawing";
  import Firefly from "./Firefly.svelte";
  import { sample } from "./listening";
  import { pullOf } from "./telling";
  import type { Edit, Taste } from "./tool";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let section: number;
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  export let bare = false;
  export let alone = false;
  /** The land is the drawing: only the controls show. */
  export let landed = false;
  /** The stop the next island will take. */
  export let stop = 0;

  const texts = words.journey;

  let width = 0;
  let height = 0;

  $: ({ mode, meter } = piece);
  $: ({ chords } = piece.sections[section]);
  $: if (stop >= chords.length) stop = 0;
  $: bar = barOf(meter);
  $: room = roomIn(width, height);
  $: size = room.small ? 21 : Math.min(40, (room.bottom - room.top) / 12);
  $: visited = piece.sections.flatMap(({ chords }) => chords);
  $: spots = width ? spotsIn(mode, size, { ...room, top: room.top + 16 }, visited) : [];
  $: seats = new Map(spots.map((spot) => [spot.id, spot]));
  $: idOf = (chord: Chord) => nameOf(natural(mode, chord));
  $: islandOf = (chord: Chord): Spot => seats.get(idOf(chord)) ?? { chord, id: idOf(chord), home: false, light: 0, tension: 0, far: true, x: room.left + size, y: room.top + size };

  $: ways = chords.map((chord, index) => {
    const [from, to] = [islandOf(chord), islandOf(chords[(index + 1) % chords.length])];
    return { from, to, last: index === chords.length - 1, ...wayBetween(from, to, size * 1.35) };
  });
  $: visits = spots.map((spot) => chords.flatMap((chord, index) => (idOf(chord) === spot.id ? [index] : [])));

  $: sounding = at === null ? -1 : Math.floor(at / bar) % chords.length;
  /** The firefly rests on an island, then flies to the next during the last third of the bar. */
  $: flight = at === null ? 0 : Math.max(0, ((at % bar) / bar - 0.66) / 0.34);
  $: firefly = sounding < 0 || !ways[sounding] ? null : ways[sounding].along(flight * flight * (3 - 2 * flight));

  $: origin = islandOf(chords[(stop + chords.length - 1) % chords.length]);
  $: currents = currentsFrom(mode, origin.chord, spots).map(({ spot, pull }) => ({ pull, id: spot.id, ...wayBetween(origin, spot, size * 1.25) }));

  $: label = (chord: Chord) => chordName(piece, chord, locale);
  /** Only one island is home: its shadow is a little further. */
  const wayTo = ({ home, far, tension }: Spot) => (home ? texts.pulls[0] : far ? texts.far : pullOf(Math.max(0.12, tension)));

  /** Waves rise with the tension: a calm sea near home, a storm far from it. */
  $: rows = Array.from({ length: 11 }, (_, index) => {
    const share = index / 10;
    const swell = mix(2, 12, share);
    const length = mix(260, 120, share);
    const y = mix(height - 24, room.top - 30, share);
    return { length, opacity: mix(0.09, 0.2, share), path: `M${-length} ${y}q${length / 4} ${-swell} ${length / 2} 0${`t${length / 2} 0`.repeat(Math.ceil((width / length) * 2) + 2)}` };
  });

  function set(index: number, chord: Chord) {
    const next = editSection(piece, section, ({ chords }) => ({ chords: chords.map((each, at) => (at === index ? chord : each)) }));
    taste(sample(next, section, index * bar, (index + 1) * bar, ["pad", "bass"]));
    edit(next);
  }

  function land(spot: Spot) {
    set(stop, spot.chord);
    stop = (stop + 1) % chords.length;
  }

  function paint(color: ChordColor | undefined) {
    const { color: _old, ...plain } = chords[stop];
    set(stop, color ? { ...plain, color } : plain);
  }

  function sail(route: Chord[]) {
    edit(editSection(piece, section, () => ({ chords: route })));
    stop = 0;
  }

  function resize(count: number) {
    if (count !== chords.length) sail(Array.from({ length: count }, (_, index) => chords[index % chords.length]));
  }

  const onKey = (action: () => void) => (event: KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    action();
  };

  /** Four stops to a line, as four bars make a phrase. */
  $: phrases = Array.from({ length: Math.ceil(chords.length / 4) }, (_, line) =>
    chords.slice(line * 4, line * 4 + 4).map((chord, index) => ({ chord, index: line * 4 + index, tension: tensionOf(mode, chord) }))
  );
  const hill = (tensions: number[]) => {
    const points = tensions.map((tension, index) => ({ x: index * 25 + 12.5, y: 44 - tension * 38 }));
    const ends = [{ x: 0, y: points[0].y }, ...points, { x: tensions.length * 25, y: points[points.length - 1].y }];
    return smooth(ends);
  };
</script>

{#if !landed}
<div class="stage chart" bind:clientWidth={width} bind:clientHeight={height}>
  <svg class="drawing" viewBox={`0 0 ${width} ${height}`}>
    <defs>
      <linearGradient id="chart-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d4d" /><stop offset="0.55" stop-color="#153a68" /><stop offset="1" stop-color="#0e5570" /></linearGradient>
    </defs>
    <rect {width} {height} fill="url(#chart-sea)" />
    {#each rows as { path, length, opacity }, index}
      <path class="swell" d={path} {opacity} style={`transform: translateX(${(((at ?? 0) / bar / 2) * (index % 2 ? -1 : 1) + 1) % 1 * length}px)`} />
    {/each}
    <text class="edge" x={room.left} y={room.top + 8}>{texts.storm} ↑</text>
    <text class="edge" x={room.left} y={room.bottom - 2}>{texts.calm}</text>
    <text class="edge" x={room.right} y={room.bottom - 2} text-anchor="end">{texts.bright} →</text>

    {#each currents as { path, pull, id } (id)}
      <path class="current" d={path} stroke-width={2 + pull * 3} opacity={0.25 + Math.min(1, pull) * 0.4} />
    {/each}
    {#each ways as { from, to, path, last }}
      {#if from.id !== to.id}<path class="way" class:last d={path} />{/if}
    {/each}

    {#each spots as spot, index (spot.id)}
      {@const color = rootOf(piece, spot.chord)}
      <g
        class="island"
        class:far={spot.far && !spot.home}
        class:sounding={sounding >= 0 && islandOf(chords[sounding]).id === spot.id}
        class:chosen={islandOf(chords[stop]).id === spot.id}
        style={`transform: translate(${spot.x}px, ${spot.y}px)`}
        role="button"
        tabindex="0"
        aria-label={texts.island(label(spot.chord), wayTo(spot))}
        data-testid={`island-${spot.id}`}
        on:click={() => land(spot)}
        on:keydown={onKey(() => land(spot))}
      >
        <path class="shore" d={coastOf(spot.id, size * 1.52)} />
        <path class="shore near" d={coastOf(spot.id, size * 1.26)} />
        <path class="ground" d={coastOf(spot.id, size)} fill={tint(color, 0.72, 0.13)} />
        <path d={coastOf(spot.id, size * 0.78)} fill={tint(color, 0.84, 0.12)} transform={`translate(0 ${-size * 0.08})`} />
        {#if spot.home}<path class="house" d="M-7 0V-7L0-13 7-7V0Z" transform={`translate(0 ${-size * 0.92}) scale(${size / 30})`} />{/if}
        <text text-anchor="middle" y="5" class:tight={label(spot.chord).length > 4}>{label(spot.chord)}</text>
        {#if $names && !room.small && (sounding < 0 ? islandOf(chords[stop]).id : islandOf(chords[sounding]).id) === spot.id}
          <text class="note-tag" text-anchor="middle" y={size + 21}>{chordNotes(piece, spot.chord, locale).join(" · ")}</text>
        {/if}
        {#each visits[index] as visit, turn}
          {@const seat = polar(size * 1.32, 0.14 + turn * 0.13)}
          <g class="stamp" class:next={visit === stop} transform={`translate(${seat.x} ${seat.y})`}>
            <circle r={room.small ? 7.5 : 10} />
            <text text-anchor="middle" y="4">{visit + 1}</text>
          </g>
        {/each}
      </g>
    {/each}
    {#if firefly}<Firefly x={firefly.x} y={firefly.y - size * 1.15} />{/if}
  </svg>
</div>
{/if}

<aside class="panel">
  <slot name="top" />
  <NoteSwitch notes={chordNotes(piece, chords[sounding < 0 ? stop : sounding], locale)} />
  {#if !alone}
    <section class="field">
      <h2>{texts.stops}</h2>
      <div class="relief">
        {#each phrases as phrase}
          <div class="phrase">
            <svg viewBox={`0 0 ${phrase.length * 25} 50`} preserveAspectRatio="none" aria-hidden="true"><path d={`${hill(phrase.map(({ tension }) => tension))}V50H0Z`} /></svg>
            {#each phrase as { chord, index, tension }}
              <button
                class:chosen={index === stop}
                class:sounding={index === sounding}
                style={`--rise: ${tension * 38}px; --hue-color: ${tint(rootOf(piece, chord))}`}
                aria-label={texts.stop(index + 1, label(chord))}
                aria-current={index === stop ? "true" : undefined}
                on:click={() => {
                  stop = index;
                  taste(sample(piece, section, index * bar, (index + 1) * bar, ["pad", "bass"]));
                }}
                data-testid={`stop-${index + 1}`}
              ><i></i><span>{label(chord)}</span></button>
            {/each}
          </div>
        {/each}
      </div>
      <p class="aside">{landed ? texts.sparks : texts.current}</p>
    </section>
  {/if}

  {#if !bare}
    <section class="field">
      <h2>{texts.colors}</h2>
      <div class="chips">
        <button aria-pressed={!chords[stop].color} on:click={() => paint(undefined)}>{texts.plain}</button>
        {#each colorsOf(mode, chords[stop]) as color}
          <button aria-pressed={chords[stop].color === color} on:click={() => paint(color)} data-testid={`color-${color}`}>{texts.color[color]} <small>{label({ ...chords[stop], color })}</small></button>
        {/each}
      </div>
    </section>

    <div class="field">
      <div class="segments" role="radiogroup" aria-label={texts.bars}>
        {#each [4, 8] as count}
          <label><input class="visually-hidden" type="radio" name="bars" value={count} checked={chords.length === count} on:change={() => resize(count)} />{texts.bar(count)}</label>
        {/each}
      </div>
      <button on:click={() => sail(follow(piece, piece.sections[section]))} data-testid="follow">{texts.follow}</button>
    </div>

    <details class="field">
      <summary>{texts.famous}</summary>
      <ul class="routes">
        {#each journeysIn(mode) as { id, chords: route }}
          <li>
            <button on:click={() => sail(route.length < chords.length ? [...route, ...route] : route)}>
              <svg viewBox={`0 0 ${route.length * 25} 50`} preserveAspectRatio="none" aria-hidden="true"><path d={hill(route.map((chord) => tensionOf(mode, chord)))} /></svg>
              <strong>{texts.routes[id]}</strong>
              <small>{route.map(label).join(" ")}</small>
            </button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  <slot name="bottom" />
</aside>
