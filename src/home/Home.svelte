<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { homeOfMelody } from "../compose/perform";
  import type { Piece } from "../compose/piece";
  import { unswung } from "../compose/rhythm";
  import { Player } from "../compose/sound/player";
  import { climb, scaleOf } from "../compose/theory";
  import { trace, type Place, type ThemeNote } from "../compose/theme";
  import { PARTS, type PartId } from "../compose/voices";
  import { hasKeptIsland } from "../data/keptIsland";
  import { between, mayDraw, pointerIn, type Point } from "../studio/compose/drawing";
  import { patience } from "../studio/compose/listening";
  import { findPiece, keepPiece, listPieces } from "../studio/compose/pieces";
  import { Pace } from "../studio/world/pace";
  import { locale } from "../ui/i18n";
  import Door from "./Door.svelte";
  import { Garland, placeIn, type Band } from "./garland";
  import { glowOf, read, sketch, verseAt, type Moment } from "./music";
  import { fall } from "./pictures/fall";
  import { land } from "./pictures/land";
  import { lights } from "./pictures/lights";
  import { river } from "./pictures/river";
  import { rose } from "./pictures/rose";
  import type { Picture } from "./pictures/sheet";
  import { stones } from "./pictures/stones";
  import Shelves from "./Shelves.svelte";
  import { dream, FIRST, grow } from "./tune";
  import { glimmer } from "./water";
  import { words } from "./words";

  document.documentElement.lang = locale;

  const HOME = import.meta.env.BASE_URL;
  const STUDIO = `${HOME}studio/#/`;

  type DoorId = keyof typeof words.doors;
  /** The doors, where they lead, the hue of their light, the part of the music that makes it pulse, and who draws what is behind. */
  const DOORS: Array<{ id: DoorId; href: string; hue: number; part: PartId; scene: () => Picture }> = [
    { id: "learn", href: `${STUDIO}learn`, hue: 78, part: "melody", scene: lights },
    { id: "genres", href: `${STUDIO}learn/genres`, hue: 205, part: "drums", scene: river },
    { id: "compose", href: `${STUDIO}compose`, hue: 312, part: "cascade", scene: rose },
    { id: "world", href: `${STUDIO}world`, hue: 48, part: "pad", scene: land },
    { id: "midi", href: `${STUDIO}midi`, hue: 180, part: "counter", scene: fall },
    { id: "island", href: `${HOME}island/`, hue: 262, part: "bass", scene: stones }
  ];
  /** Milliseconds a browser may take before it lets the sound out. */
  const HUSH = 1000;

  /** The music of the sky: ours, the last piece the visitor kept, or the one they have just drawn. */
  let piece: Piece = FIRST;
  let origin: "first" | "kept" | "drawn" = "first";
  /** The browser has no room for what was drawn. */
  let lost = false;
  let ownIsland = false;
  let pictures: Picture[] = [];

  let sky: HTMLCanvasElement;
  let band: HTMLDivElement;
  let listen: HTMLButtonElement;
  let another: HTMLButtonElement;
  let [width, height] = [0, 0];
  const doors: Door[] = [];

  let drag: { finger: number; line: ThemeNote[]; size: number; last: Place; under: number; moved: boolean } | null = null;
  /** Where a mouse is over the sky, or a finger that draws. */
  let hand: Point | null = null;
  /** The part that comes forward, as someone stands at its door. */
  let near: PartId | null = null;
  let playing = false;
  let tuning = false;
  /** When the music was last asked for. */
  let asked = 0;
  /** The browser waits for a real click before it lets the music out. */
  let calling = false;
  let trouble = false;

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const garland = new Garland();
  let ratio = 0;
  let pace: Pace;
  const late = patience();
  let frame = 0;
  let before = 0;
  let clock = 0;

  const player = new Player(() => ({ piece, performance: music.performance, focus }));
  $: music = read(piece);
  $: focus = near ? (Object.fromEntries(PARTS.map((id) => [id, id === near ? 1 : 0.35])) as Record<PartId, number>) : undefined;
  $: if (focus || !near) void player.refresh().catch(() => {});
  $: name = origin === "kept" && piece.name ? words.quoted(piece.name) : "";
  $: about =
    trouble ? words.trouble
    : calling ? words.about.calling
    : origin === "drawn" && !lost ? words.about.drawn
    : origin === "kept" && name ? words.about.kept(name)
    : words.about.first;
  /** The piece that goes through the doors with the visitor. */
  $: carried = origin === "first" || lost ? null : piece.id;
  /** The doors that lead to something of the visitor's, and what they say then. */
  $: signs = {
    ...(carried && {
      compose: { href: `${STUDIO}compose/${carried}`, about: words.carried.compose(name) },
      world: { href: `${STUDIO}world/${carried}`, about: words.carried.world(name) }
    }),
    ...(ownIsland && { island: { href: `${HOME}island/?island=mine`, about: words.mine } })
  } as Partial<Record<DoorId, { href: string; about: string }>>;

  onMount(() => {
    arrive();
    frame = requestAnimationFrame(loop);
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    player.stop();
  });

  /** Takes up the last piece of the visitor, if there is one with a tune. What was drawn and never kept stays in the sky. */
  function arrive() {
    if (origin !== "drawn" || findPiece(piece.id)) {
      const last = listPieces().find((each) => read(each).verses[0].stars.length > 1);
      [piece, origin] = last ? [last, "kept"] : [FIRST, "first"];
    }
    trouble = calling = false;
    ownIsland = hasKeptIsland();
    pictures = DOORS.map(({ scene }) => scene());
  }

  function bandIn(): Band {
    const box = sky.getBoundingClientRect();
    const [line, start, end] = [band, listen, another].map((part) => part.getBoundingClientRect());
    // The line hangs from the two buttons, or comes from beyond the page when they stand below it.
    const beside = start.bottom > line.top && start.top < line.bottom;
    const [from, to] = beside ? [start.right, end.left] : [box.left, box.right];
    return {
      scale: between(line.width / 900, 0.66, 1),
      left: line.left - box.left + line.width * (beside ? 0.1 : 0.06),
      right: line.right - box.left - line.width * (beside ? 0.07 : 0.03),
      top: line.top - box.top,
      bottom: line.bottom - box.top,
      from: from - box.left,
      to: to - box.left,
      middle: (beside ? start.top + start.height / 2 : line.top + line.height / 2) - box.top,
      floor: doors[0].box().bottom - box.top
    };
  }

  function loop(time: number) {
    frame = requestAnimationFrame(loop);
    playing = player.wanted;
    tuning = late(playing && !player.playing, time);
    // A finger that has drawn is not a click for every browser: the button then has to ask for one.
    if (playing && player.hushed && time - asked > HUSH) {
      player.stop();
      calling = true;
    }
    if (ratio !== window.devicePixelRatio) {
      ratio = window.devicePixelRatio;
      pace = new Pace(Math.min(2, ratio || 1));
    }
    const heard = player.position();
    const seconds = Math.min(0.1, (time - before) / 1000);
    // At rest, the evening moves slowly: half the pictures do.
    const lively = heard !== null || drag !== null || hand !== null || !garland.settled;
    if (!pace.due(seconds) || (!lively && seconds < 0.03)) return;
    // Once a second, doors out of sight are painted too: a page scrolls faster than it paints, and none must be found empty.
    const all = Math.floor(time / 1000) > Math.floor(before / 1000);
    before = time;
    if (!still) clock += seconds;
    const start = performance.now();
    const now = heard === null ? null : unswung(piece.meter, piece.swing, heard);
    paint({ now, clock, seconds, glow: glowOf(music, heard), still }, all);
    pace.learn(seconds, (performance.now() - start) / 1000);
  }

  function paint(moment: Moment, all: boolean) {
    const { density } = pace;
    const [wide, high] = [Math.round(width * density), Math.round(height * density)];
    if (!wide || !high) return;
    if (sky.width !== wide || sky.height !== high) [sky.width, sky.height] = [wide, high];
    const ctx = sky.getContext("2d")!;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const page = sky.getBoundingClientRect();
    const boxes = doors.map((door) => door.box());
    glimmer(
      ctx,
      boxes.map(({ left, top, width, height }, index) => ({ left: left - page.left, top: top - page.top, width, height, hue: DOORS[index].hue, light: near === DOORS[index].part ? 1 : moment.glow[DOORS[index].part] })),
      moment.clock
    );
    const [first] = music.verses;
    garland.paint(ctx, bandIn(), drag ? sketch(piece, drag.line, first) : moment.now === null ? first : verseAt(music, moment.now), moment, hand, drag !== null);
    boxes.forEach(({ top, bottom }, index) => (all || (bottom > 0 && top < innerHeight)) && doors[index].paint(music, moment, density));
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  async function play() {
    trouble = calling = false;
    asked = performance.now();
    await player.play(0).catch(() => (trouble = true));
  }

  function toggle() {
    if (player.wanted) player.stop();
    else void play();
  }

  // ─── Drawing ───────────────────────────────────────────────────────────

  function take(line: ThemeNote[]) {
    player.stop();
    const names = new Set(listPieces().map(({ name }) => name));
    let number = 1;
    while (names.has(words.tune(number))) number++;
    piece = { ...grow(piece, line), name: words.tune(number) };
    origin = "drawn";
    lost = false;
    void play();
  }

  /** What was drawn is kept when its visitor follows a link, in this page or in another tab, and not before. Without room for it, the link only works the second time: they know by then. */
  function keep(event: MouseEvent) {
    if (origin !== "drawn" || !(event.target as Element).closest("a") || keepPiece(piece)) return;
    if (!lost) event.preventDefault();
    lost = true;
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag)) return;
    band.setPointerCapture(event.pointerId);
    const { stars, size } = music.verses[0];
    drag = { finger: event.pointerId, line: stars.map(({ at, length, step }) => ({ at, length, step })), size, last: placeIn(bandIn(), size, pointerIn(event, sky)), under: -1, moved: false };
    stroke(event);
  }

  function stroke(event: PointerEvent) {
    const point = pointerIn(event, sky);
    hand = drag || event.pointerType === "mouse" ? point : null;
    if (drag?.finger !== event.pointerId) return;
    if (player.wanted) player.stop();
    garland.mark(point);
    const last = placeIn(bandIn(), drag.size, point);
    const { theme: line, under, touched } = trace(drag.line, drag.last, last);
    if (touched >= 0 || under !== drag.under) ring(line[touched >= 0 ? touched : under]);
    drag = { ...drag, line, last, under, moved: drag.moved || touched >= 0 };
  }

  /** Each star rings as the hand goes by. */
  function ring(note?: ThemeNote) {
    if (!note) return;
    const midi = homeOfMelody(piece) + climb(scaleOf(piece.mode), note.step);
    void player.taste([{ part: "melody", at: 0, length: Math.min(4, note.length), midi, velocity: 0.62, nudge: 0 }]).catch(() => {});
  }

  function release(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    stroke(event);
    const { line, moved } = drag;
    leave(event);
    if (moved) take(line);
    else {
      player.stop();
      void play();
    }
  }

  function leave(event: PointerEvent) {
    if (drag && drag.finger !== event.pointerId) return;
    drag = null;
    if (event.type !== "pointerup" || event.pointerType !== "mouse") hand = null;
  }
</script>

<svelte:head>
  <title>{words.page}</title>
</svelte:head>

<svelte:window
  on:click={keep}
  on:auxclick={keep}
  on:contextmenu={keep}
  on:pageshow={(event) => event.persisted && arrive()}
  on:pagehide={() => player.stop()}
  on:storage={() => playing || drag || arrive()}
/>

<div class="kit home">
  <main class="scene">
    <canvas class="sky" bind:this={sky} bind:clientWidth={width} bind:clientHeight={height} aria-hidden="true"></canvas>
    <header>Museeka</header>
    <h1>
      {#each words.title as sentence}<span>{sentence}</span>{" "}{/each}
    </h1>
    <p class="about" role={trouble ? "alert" : "status"}>{about}</p>

    <div class="line">
      <button class="main" class:tuning class:calling bind:this={listen} on:click={toggle} data-testid="listen">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M8.5 6v12M15.5 6v12" : "M9 6.5v11l9-5.5z"} /></svg>
        <span>{playing ? words.pause : words.listen}</span>
      </button>
      <div
        class="band"
        role="img"
        aria-label={words.line}
        bind:this={band}
        on:pointerdown={press}
        on:pointermove={stroke}
        on:pointerup={release}
        on:pointercancel={leave}
        on:pointerleave={() => drag || (hand = null)}
        data-testid="line"
      ></div>
      <button class="another" bind:this={another} on:click={() => take(dream(piece))} data-testid="another">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></svg>
        <span>{words.another}</span>
      </button>
    </div>

    <ul class="doors">
      {#each DOORS as { id, href, hue, part }, index (id)}
        <Door {id} {href} about={words.doors[id][1]} {...signs[id]} picture={pictures[index]} {hue} name={words.doors[id][0]} onNear={(here) => (near = here ? part : near === part ? null : near)} bind:this={doors[index]}>
          {#if id === "island"}
            {#if carried}
              <a class="second" href={`${STUDIO}music/${carried}`} data-testid="grow-island">{words.plant}</a>
            {:else if !ownIsland}
              <a class="second" href={`${STUDIO}music`} data-testid="grow-island">{words.grow}</a>
            {/if}
            {#if ownIsland}<a class="second" href={`${HOME}island/`} data-testid="public-island">{words.ours}</a>{/if}
          {/if}
        </Door>
      {/each}
    </ul>
  </main>

  <Shelves />
  {#if lost}<p class="notice" role="alert">{words.lost}</p>{/if}
</div>
