<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import type { Gesture } from "../../compose/advice";
  import { cellSize, FASTEST, layBare, SLOWEST, writeNotes, type Piece } from "../../compose/piece";
  import { stepSeconds } from "../../compose/rhythm";
  import { mod, MODES } from "../../compose/theory";
  import { LOWEST, trace, type Place } from "../../compose/theme";
  import { during } from "../../compose/tide";
  import { worldOf } from "../../compose/worlds";
  import { formatTime } from "../../ui/tracks";
  import { between, mayDraw, mix, pointerIn, type Point } from "../compose/drawing";
  import { isWhole, passageAt, presenceIn, sample } from "../compose/listening";
  import type { Approach, Edit, Hand, Taste } from "../compose/tool";
  import { words } from "../compose/words";
  import { aim, courseIn, glide, type Shot } from "./camera";
  import { handlesIn, type Handle } from "./handles";
  import { echoOf, move, nudge, sameMusic, shine, sourceOf, type Echo, type Grip, type Nudge } from "./hands";
  import { Landscape, lift, settle } from "./landscape";
  import { placeAt, seen } from "./lens";
  import { Pace } from "./pace";
  import { scoreOf } from "./score";
  import { beside, RUNG, Signs, summitOf } from "./signs";

  /** A piece as a land where every gesture is made in place: a drag changes what it holds, a tap comes closer. */
  export let piece: Piece;
  /** The gesture seen closer, or null over the whole land. */
  export let gesture: Gesture | null;
  /** The passage worked on, and what is chosen in it. */
  export let passage: number;
  export let chosen: number;
  /** The appearance of the theme being written apart from the others. */
  export let cell: number | null;
  /** The step of the piece being heard, null in silence, and the one where the music waits. */
  export let now: number | null;
  export let place: number;
  /** Layers heard when a game chooses them, null when the tide does. */
  export let intensity: number | null;
  export let edit: Edit;
  export let taste: Taste;
  /** Listens from a step of the piece. */
  export let seek: (step: number) => void;
  export let approach: Approach;
  /** Whether a hand is changing the land, and whether something of it has the keyboard: what lies over it makes room. */
  export let held = false;
  export let keyed = false;

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  /** Seconds the eye stays where a hand has led it, before it follows the music again. */
  const PATIENCE = 3;
  /** Notches in a turn of the wheel. */
  const NOTCHES = 6;

  let stage: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  /** The world that goes stays a moment over the one that comes. */
  let leaving: HTMLCanvasElement;
  let landscape: Landscape | undefined;
  const signs = new Signs();
  /** The page, and the part of it nothing covers. */
  let [wide, high, width, height] = [0, 0, 0, 0];
  const pace = new Pace(Math.min(2, window.devicePixelRatio || 1));
  let { density } = pace;

  let frame = 0;
  let shot: Shot | null = null;
  /** Seconds, on the clock of the page and on that of the land. */
  let [before, clock] = [0, 0];
  /** Where a hand has led the eye, and until when it stays there. */
  let led: { step: number; until: number } | null = null;
  /** The passage around the eye. */
  let here = 0;

  type Drag = {
    finger: number;
    grip: Grip | null;
    /** Until it moves, a hand only touches. */
    kind: "touch" | "pan" | "change" | "stroke";
    /** The piece and the camera when the hand came down. */
    from: Piece;
    shot: Shot;
    start: Point;
    last: Point;
    /** Notches done so far, and turns of the wheel. */
    reached: number;
    turned: number;
  };
  let drag: Drag | null = null;
  /** What a mouse is over, and where it is. */
  let hovered: Grip | null = null;
  let mouse: Point | null = null;
  /** How far the wheel is from where it rolls by itself, in turns. */
  let spin = 0;
  /** What the arrows have done to a handle, as long as nothing else changes the piece. */
  let nudged: (Nudge & { hand: string }) | null = null;
  /** The handle that has the keyboard, and the last that had it among those of its kind. */
  let focused: string | null = null;
  let stops: Record<string, string> = {};
  let nodes: Record<string, HTMLElement> = {};

  $: letGo(piece);
  $: here = Math.min(here, piece.tide.length - 1);
  $: section = piece.tide[passage].section;
  $: near = !isWhole(gesture);
  $: drawn =
    gesture === "theme" ? layBare(piece, section, cell)
    : gesture === "loop" && intensity !== null ? { ...piece, tide: piece.tide.map((each) => ({ ...each, level: intensity! })) }
    : piece;
  $: score = scoreOf(drawn);
  $: heard = presenceIn(piece, gesture, passage, intensity);
  $: size = cellSize(piece, piece.sections[section]);
  /** The figure being written, in steps of the piece. */
  $: first = score.starts[passage] + (cell ?? 0) * size;
  /** The theme is seen where it is written, wherever it is heard. */
  $: sounding = now !== null && gesture === "theme" ? first + mod(now - score.starts[passage], size) : now;
  $: course = courseIn({ width, height }, gesture !== null);
  $: if (landscape && wide && high) landscape.resize(wide, high, density);
  $: leave(worldOf(piece));

  $: around = near || gesture === "tide" ? passage : here;
  $: handles = gesture === "wheel" ? [] : handlesIn(piece, score, gesture, around, cell);
  $: active = handles.find(({ id }) => id === focused);
  /** Not all browsers tell when what has the keyboard goes away. */
  $: if (focused && !active) onBlur();
  /** The eye stays with the keyboard, even when the piece changes under it. The sun and the wheel are always in sight. */
  $: watched = active && active.grip.kind !== "sun" && active.grip.kind !== "wheel" ? active.step : null;
  $: if (watched !== null) lead(watched);
  $: held = drag?.kind === "change" || drag?.kind === "stroke";
  $: pointed = drag ? (drag.kind === "pan" ? null : drag.grip) : active?.grip ?? hovered;
  $: cursor =
    drag?.kind === "pan" ? "grabbing"
    : gesture === "theme" && !pointed ? "crosshair"
    : !pointed || pointed.kind === "sun" || pointed.kind === "wheel" ? "grab"
    : "ns-resize";

  onMount(() => {
    landscape = new Landscape(canvas);
    frame = requestAnimationFrame(loop);
  });
  onDestroy(() => cancelAnimationFrame(frame));

  // ─── Painting ──────────────────────────────────────────────────────────

  let world = worldOf(piece);
  function leave(next: typeof world) {
    if (next === world) return;
    world = next;
    leaving.width = canvas.width;
    leaving.height = canvas.height;
    leaving.getContext("2d")!.drawImage(canvas, 0, 0);
    leaving.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 1 : 900, easing: "ease-in-out", fill: "forwards" });
  }

  function loop(time: number) {
    frame = requestAnimationFrame(loop);
    const seconds = Math.min(0.25, Math.max(0, time / 1000 - before));
    if (!pace.due(seconds)) return;
    before = time / 1000;
    if (!landscape || !width || !height || !wide) return;
    if (!still) clock += seconds;
    const start = performance.now();
    paint(landscape, seconds);
    pace.learn(seconds, (performance.now() - start) / 1000);
    density = pace.density;
  }

  function paint(landscape: Landscape, seconds: number) {
    if (led && !drag && before > led.until) led = null;
    const eye = led?.step ?? sounding ?? place;
    if (!drag && watched === null) here = near ? passage : passageAt(piece, mod(eye, score.total));
    const page = { width, height };
    // Whoever wants less motion sees the land turn like pages, two bars at a time.
    const step = still ? (Math.floor(eye / score.bar / 2) + 0.5) * 2 * score.bar : eye;
    const goal = aim(score, during(piece, here), { gesture, passage, step, cell: [first, first + size] }, page);
    // It opens as a little planet, that unrolls under the eyes.
    shot ??= still ? goal : aim(score, during(piece, here), { gesture: "loop", passage, step, cell: [first, first + size] }, page);
    // Under a hand, the land keeps still.
    shot = glide(shot, drag ? { ...goal, lens: shot.lens, bend: shot.bend } : goal, still ? 1 : settle(seconds, 0.42), score.total);
    if (drag?.kind === "change" && drag.grip?.kind === "sun") shot.sun = sunUnder(drag);
    if (!drag) spin = Math.abs(spin) < 0.003 ? 0 : mix(spin, 0, still ? 1 : settle(seconds, 0.12));
    rolling = mix(rolling, gesture === "wheel" ? 0 : 1, still ? 1 : settle(seconds, 0.18));

    landscape.draw(drawn, score, { world, shot, passage: here, heard, spin, rolling, place }, sounding, clock, seconds);
    const hand = drag?.start ?? null;
    const under = hand ?? (hovered && !active ? mouse : null);
    signs.draw(
      {
        easel: landscape.easel!, frame: page, piece, score, shot, gesture, passage: gesture === null ? here : passage, chosen, cell,
        grip: pointed, held: held || focused !== null, hand, near: under ? placeAt(shot.lens, under).step : shot.lens.step
      },
      still ? 1 : settle(seconds, 0.12)
    );
    for (const { id, grip, step, height } of handles) {
      const node = nodes[id];
      if (!node) continue;
      const { x, y } =
        grip.kind === "sun" ? shot.sun
        : grip.kind === "wheel" ? shot.wheel
        : grip.kind === "hill" ? summitOf({ shot, score, piece }, score.hills.findIndex((hill) => hill.passage === grip.passage && hill.bar === grip.bar))
        : seen(shot.lens, beside(shot.lens.step, step, score.total), height);
      node.style.transform = `translate(${between(x, 0, page.width)}px, ${between(y, 0, page.height)}px)`;
    }
  }
  /** How much of the wheel is left to paint: seen closer, it has its own drawing. */
  let rolling = 1;

  // ─── Changing ──────────────────────────────────────────────────────────

  /** What a hand was about to take may be gone once the piece has changed. */
  function letGo(_: Piece) {
    hovered = null;
    if (drag?.kind === "touch") drag = null;
  }

  /** Lets what has changed be heard, for those who work in silence. */
  function hear(next: Piece, { passage, from, steps, parts }: Echo) {
    const bared = gesture === "theme" ? layBare(next, section, cell) : next;
    taste(sample(during(bared, passage), next.tide[passage].section, from, from + steps, parts));
  }

  function change(next: Piece, grip: Grip, hand: Hand) {
    if (sameMusic(next, piece)) return; // the end of its course: nothing to undo
    const sank = grip.kind === "water" && next.tide[grip.passage].level < piece.tide[grip.passage].level;
    const hurried = grip.kind === "sun" && during(next, grip.passage).mode === during(piece, grip.passage).mode;
    if (!sank && !hurried) hear(next, echoOf(next, grip));
    edit(next, hand);
  }

  function sunUnder({ start, last, shot: { sun } }: Drag): Point {
    return { x: between(sun.x + last.x - start.x, course.west, course.east), y: between(sun.y + last.y - start.y, course.high, course.low) };
  }

  /** Always from the piece as it was when the hand came down: what is crossed on the way leaves no trace. */
  function follow(drag: Drag, before: Point) {
    const { grip, from, start, last, shot } = drag;
    if (!grip) return;
    if (grip.kind === "sun") {
      const { x, y } = sunUnder(drag);
      const mode = MODES[Math.round(((y - course.high) / (course.low - course.high)) * (MODES.length - 1))];
      const tempo = Math.round(mix(SLOWEST, FASTEST, (x - course.west) / (course.east - course.west)) / 2) * 2;
      return change(shine(from, grip.passage, mode, tempo), grip, drag);
    }
    const up = start.y - last.y;
    let by = 0;
    if (grip.kind === "wheel") {
      const turnOf = ({ x, y }: Point) => Math.atan2(x - shot.wheel.x, shot.wheel.y - y) / 2 / Math.PI;
      const turned = mod(turnOf(last) - turnOf(before) + 0.5, 1) - 0.5;
      drag.turned += turned;
      spin += turned;
      by = Math.round(drag.turned * NOTCHES);
    } else if (grip.kind === "hill") by = Math.round(up / RUNG);
    else if (grip.kind === "water") by = Math.round(up / Math.max(9, shot.lens.rise * shot.swell));
    else by = Math.round(up / Math.max(9, shot.lens.rise * (lift(1) - lift(0))));
    if (by === drag.reached) return;
    drag.reached = by;
    change(move(from, grip, by), grip, drag);
  }

  /** A theme is drawn in one stroke: every note it crosses takes its height. */
  function stroke(drag: Drag, from: Point, to: Point) {
    const placeOf = (point: Point): Place => {
      const { step, height } = placeAt(drag.shot.lens, point);
      return { at: step - beside(drag.shot.lens.step, first, score.total), step: (height - lift(0)) / (lift(1) - lift(0)) };
    };
    const { theme, path } = piece.sections[section];
    const drawn = trace((cell === null ? null : path[cell].own) ?? theme, placeOf(from), placeOf(to));
    if (drawn.under >= 0) chosen = drawn.under;
    if (drawn.touched >= 0) change(writeNotes(piece, section, cell, drawn.theme), { kind: "note", passage, apart: cell, index: drawn.touched }, drag);
  }

  // ─── Hands ─────────────────────────────────────────────────────────────

  /** What a hand would take at a point: each gesture makes its own things easier to take. */
  function gripAt(point: Point): Grip | null {
    const target = landscape!.under(point);
    const { step, height } = placeAt(shot!.lens, point);
    const at = mod(step, score.total);
    if (target.kind === "wheel") return { kind: "wheel", passage: here };
    if (gesture === "loop") return null;
    if (gesture === "theme" && height > lift(LOWEST) - 0.06) return null; // here one draws
    if (target.kind === "sun" || (gesture === "light" && target.kind === "sky")) return { kind: "sun", passage: here };
    if (gesture === "tide") return { kind: "water", passage: passageAt(piece, at) };
    if (gesture === "stars" && (target.kind === "sky" || target.kind === "bird")) {
      const index = Math.floor((at - score.starts[passage]) / size);
      return index >= 0 && index < piece.sections[section].path.length ? { kind: "group", passage, cell: index } : null;
    }
    if (target.kind === "hill") return { kind: "hill", passage: score.hills[target.hill].passage, bar: score.hills[target.hill].bar };
    return target.kind === "bird" || target.kind === "water" ? target : null;
  }

  function press(event: PointerEvent) {
    if (!mayDraw(event, drag) || !shot) return;
    if (focused) nodes[focused]?.blur(); // a hand takes over from the keyboard
    const start = pointerIn(event, stage);
    stage.setPointerCapture(event.pointerId);
    drag = { finger: event.pointerId, grip: gripAt(start), kind: "touch", from: piece, shot, start, last: start, reached: 0, turned: 0 };
    hovered = null;
    if (gesture === "theme" && !drag.grip) {
      drag.kind = "stroke";
      stroke(drag, start, start);
    }
  }

  function pull(event: PointerEvent) {
    if (!shot) return;
    const point = pointerIn(event, stage);
    if (!drag) {
      keyed = false;
      mouse = event.pointerType === "mouse" ? point : null;
      return void (hovered = mouse && gripAt(mouse));
    }
    if (drag.finger !== event.pointerId) return;
    const { grip, start, last } = drag;
    if (drag.kind === "touch") {
      const [across, up] = [Math.abs(point.x - start.x), Math.abs(point.y - start.y)];
      if (Math.hypot(across, up) < 6) return;
      const anywhere = grip?.kind === "sun" || grip?.kind === "wheel";
      // A planet turns, whatever is under the hand.
      drag.kind = grip && gesture !== "loop" && (anywhere || up >= across) ? "change" : "pan";
      if (drag.kind === "pan") drag.start = point;
    }
    drag.last = point;
    if (drag.kind === "pan") pan(drag);
    else if (drag.kind === "stroke") stroke(drag, last, point);
    else follow(drag, last);
    drag = drag;
  }

  function release(event: PointerEvent) {
    if (drag?.finger !== event.pointerId) return;
    const done = drag;
    drag = null;
    if (done.kind === "touch" && event.type === "pointerup") void tap(done);
    else if (done.kind === "pan" && near) turnPage(done);
    if (led) led.until = before + PATIENCE;
  }

  /** What is touched comes closer, and is heard. */
  async function tap({ grip, start }: Drag) {
    const step = mod(placeAt(shot!.lens, start).step, score.total);
    if (gesture === "loop" && !grip) return seek(step);
    if (gesture === "tide" && grip?.kind === "water") {
      closer(grip);
      await tick(); // the eye has turned to the whole passage: it goes where the music does
      return seek(step);
    }
    if (grip) hear(piece, echoOf(piece, grip));
    if (grip || gesture === null) closer(grip ?? { kind: "sun", passage: here });
  }

  function closer(grip: Grip) {
    if (grip.kind === "bird") {
      const { apart, index } = sourceOf(piece, grip.bird);
      return approach("theme", { passage: grip.bird.passage, chosen: index, cell: apart });
    }
    const { passage } = grip;
    if (grip.kind === "sun") approach("light", { passage });
    else if (grip.kind === "wheel") approach("wheel", { passage });
    else if (grip.kind === "hill") approach("journey", { passage, chosen: grip.bar });
    else if (grip.kind === "note") approach("theme", { passage, chosen: grip.index, cell: grip.apart });
    else if (grip.kind === "group") approach("stars", { passage, chosen: grip.cell });
    else approach("tide", { passage, chosen: passage });
  }

  // ─── Travelling ────────────────────────────────────────────────────────

  /** Leads the eye to a step, from where the music will start. It stays there as long as the keyboard does, or lets the music lead again after a while. */
  function lead(step: number) {
    const there = mod(near ? between(step, score.starts[passage], score.starts[passage + 1] - 1) : step, score.total);
    if (now === null) place = there;
    if (watched !== null) led = { step: there, until: Infinity };
    else led = now === null ? null : { step: there, until: before + PATIENCE };
  }

  /** The eye goes back to the music at once. */
  export const rejoin = () => (led = null);

  /** The land goes with the finger. */
  function pan({ start, last, shot: { lens } }: Drag) {
    const step = lens.step + placeAt(lens, start).step - placeAt(lens, last).step;
    shot = { ...shot!, lens: { ...shot!.lens, step } };
    // The camera looks a little ahead of what it follows, except around the planet.
    lead(gesture === "loop" ? step : step - (width / lens.scale) * 0.1);
  }

  /** Seen closer, a long pull leads to the next passage. */
  function turnPage({ start, last }: Drag) {
    const by = start.x - last.x;
    if (Math.abs(by) > width * 0.3) approach(gesture, { passage: mod(passage + Math.sign(by), piece.tide.length) });
  }

  function scroll(event: WheelEvent) {
    if (!shot || drag || event.ctrlKey) return; // with this key, browsers zoom
    event.preventDefault();
    const by = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    lead((led?.step ?? sounding ?? place) + (by * (event.deltaMode ? 16 : 1)) / shot.lens.scale);
  }

  // ─── Keyboard ──────────────────────────────────────────────────────────

  const kindOf = (id: string) => id.replace(/-\d+$/, "");
  /** One stop for each kind of thing: the arrows go from one to its neighbours. */
  $: isStop = ({ id }: Handle) => {
    const kin = handles.filter((each) => kindOf(each.id) === kindOf(id));
    return id === (kin.find((each) => each.id === stops[kindOf(id)]) ?? kin[0]).id;
  };

  function onFocus(id: string) {
    focused = id;
    stops = { ...stops, [kindOf(id)]: id };
    keyed = true;
  }

  function onBlur() {
    focused = led = null;
    keyed = false;
  }

  function onKey(event: KeyboardEvent, { id, grip }: Handle) {
    keyed = true;
    const up = { ArrowUp: 1, ArrowDown: -1 }[event.key] ?? 0;
    const along = { ArrowRight: 1, ArrowLeft: -1 }[event.key] ?? 0;
    const hand = `${id} ${around}`;
    if (event.key === "Enter") closer(grip);
    else if (!up && !along) return;
    else if (grip.kind === "sun") {
      const { mode, tempo } = during(piece, grip.passage);
      change(shine(piece, grip.passage, MODES[between(MODES.indexOf(mode) - up, 0, MODES.length - 1)], between(tempo + along * 2, SLOWEST, FASTEST)), grip, hand);
    } else if (up || grip.kind === "wheel") {
      if (nudged?.hand !== hand || !sameMusic(nudged.piece, piece)) nudged = { hand, hold: grip, from: piece, by: 0, piece };
      nudged = { ...nudged, ...nudge(nudged, up || along) };
      change(nudged.piece, grip, hand);
    } else void neighbour(id, along);
    event.preventDefault();
  }

  /** What is chosen beside the land comes into sight. */
  $: show(gesture, passage, chosen);
  function show(gesture: Gesture | null, passage: number, chosen: number) {
    if (drag) return;
    if (gesture === "journey") lead(score.starts[passage] + chosen * score.bar);
    else if (gesture === "stars") lead(score.starts[passage] + chosen * size);
    else if (gesture === "tide") lead(score.starts[passage]);
  }

  /** From one hill, bird or passage to the next, all around the land. */
  async function neighbour(id: string, by: number) {
    const kin = () => handles.filter((each) => kindOf(each.id) === kindOf(id)).map((each) => each.id);
    let next = kin()[kin().indexOf(id) + by];
    if (!next) {
      const there = mod(around + by, piece.tide.length);
      if (around === here && !near && gesture !== "tide") here = there;
      else approach(gesture, { passage: there, ...(gesture === "tide" && { chosen: there }) });
      await tick();
      next = kin().at(by > 0 ? 0 : -1)!;
    }
    nodes[next]?.focus({ preventScroll: true });
  }

  function onTurn(event: KeyboardEvent) {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    seek(mod(Math.floor((now ?? place) / score.bar) + by, score.hills.length) * score.bar);
  }
  $: seconds = (step: number) => step * stepSeconds(piece.meter, piece.tempo);
</script>

<!-- The land goes on under what lies beside it. -->
<div class="scenery" bind:clientWidth={wide} bind:clientHeight={high} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
  <canvas bind:this={leaving}></canvas>
</div>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="stage ground"
  style:cursor
  bind:this={stage}
  bind:clientWidth={width}
  bind:clientHeight={height}
  on:pointerdown={press}
  on:pointermove={pull}
  on:pointerup={release}
  on:pointercancel={release}
  on:pointerleave={() => (hovered = mouse = null)}
  on:wheel|nonpassive={scroll}
  data-testid="land"
>
  {#each handles as handle (handle.id)}
    <div
      class="handle"
      role="slider"
      tabindex={isStop(handle) ? 0 : -1}
      aria-label={handle.label}
      aria-orientation={handle.grip.kind === "wheel" ? undefined : "vertical"}
      aria-valuemin={handle.low}
      aria-valuemax={handle.high}
      aria-valuenow={handle.value}
      aria-valuetext={handle.text}
      data-testid={handle.id}
      bind:this={nodes[handle.id]}
      on:focus={() => onFocus(handle.id)}
      on:blur={onBlur}
      on:keydown={(event) => onKey(event, handle)}
    ></div>
  {/each}
  {#if gesture === "loop"}
    <div
      class="planet"
      role="slider"
      tabindex="0"
      aria-label={words.takeaway.position}
      aria-valuemin="0"
      aria-valuemax={Math.round(seconds(score.total))}
      aria-valuenow={Math.round(seconds(now ?? place))}
      aria-valuetext={formatTime(seconds(now ?? place))}
      on:keydown={onTurn}
    ></div>
  {/if}
</div>
