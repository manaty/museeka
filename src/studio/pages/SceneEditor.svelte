<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { landHeight } from "../../core/terrain";
  import type { AltitudeColor, Vec3 } from "../../core/types";
  import type { Patch } from "../../graphics/island";
  import { MuseekaRenderer } from "../../graphics/MuseekaRenderer";
  import { t } from "../../ui/i18n";
  import { FIRST_STOPS, gridStep, HEIGHT, loadLand, RADIUS, saveLand, sculpt, terrainOf, TOOLS, USUAL_LAND, type Brush, type Land } from "../land/land";
  import { words } from "../land/words";
  import "../kit.css";
  import "../maker.css";
  import { navigate } from "../router";
  import { AT_REST, bareIsland, onStage } from "../stage";

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  let stage: HTMLDivElement;
  let renderer: MuseekaRenderer | null = null;
  let notice = "";
  let frame = 0;
  let lastTime = performance.now();
  let plantTimer: ReturnType<typeof setTimeout> | undefined;

  let land: Land = loadLand() ?? USUAL_LAND;
  let past: Land[] = [];
  /** The land as it was before the change under way. */
  let before: Land | null = null;
  let brush: Brush = { tool: "raise", reach: 12, strength: 5 };
  /** Where the brush is pressed, and the height it started from. */
  let stroke: { at: [number, number]; start: number } | null = null;

  $: stops = land.stops ?? [];
  $: gradient = `linear-gradient(90deg, ${[...stops].sort((a, b) => a.t - b.t).map(({ t, color }) => `${color} ${t * 100}%`).join(", ")})`;

  onMount(() => {
    try {
      renderer = new MuseekaRenderer(stage, bareIsland(terrainOf(land)), { cinematic: true, reducedMotion });
    } catch (caught) {
      console.error(caught);
      notice = t("error_webgl");
      return;
    }
    renderer.setShot("intro");
    frame = requestAnimationFrame(loop);
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    clearTimeout(plantTimer);
    if (before) saveLand(land);
    renderer?.dispose();
  });

  function loop(now: number) {
    const dt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    frame = requestAnimationFrame(loop);
    if (stroke) {
      const { at, start } = stroke;
      mould(sculpt(land, brush, at, start, dt), { x: at[0], z: at[1], reach: brush.reach + gridStep(land) * 2 });
      ring(at);
    }
    renderer?.render(AT_REST);
  }

  // ─── Changing the land ─────────────────────────────────────────────────

  function mould(next: Land, patch?: Patch) {
    clearTimeout(plantTimer);
    before ??= land;
    land = next;
    renderer?.mouldLand(terrainOf(land), patch);
  }

  /** Ends a change. Plants only look for new places once the hand rests, so strokes can follow each other. */
  function settle() {
    if (!before) return;
    past = [...past.slice(-49), before];
    before = null;
    saveLand(land);
    plantTimer = setTimeout(() => renderer?.setLand(terrainOf(land)), 500);
  }

  function change(next: Land) {
    past = [...past.slice(-49), land];
    show(next);
  }

  function undo() {
    const last = past[past.length - 1];
    if (!last || stroke) return;
    past = past.slice(0, -1);
    show(last);
  }

  function show(next: Land) {
    clearTimeout(plantTimer);
    land = next;
    renderer?.setLand(terrainOf(land));
    saveLand(land);
  }

  const changeStop = (index: number, stop: Partial<AltitudeColor>) => mould({ ...land, stops: stops.map((old, i) => (i === index ? { ...old, ...stop } : old)) });

  // ─── Pointer and keys ──────────────────────────────────────────────────

  function placeUnder(event: PointerEvent): [number, number] | null {
    const ground = renderer?.raycastToTerrain(...onStage(event, stage));
    return ground && Math.hypot(ground[0], ground[2]) < land.radius ? [ground[0], ground[2]] : null;
  }

  function ring(at: [number, number] | null) {
    const place: Vec3 | null = at && [at[0], 0, at[1]];
    renderer?.circle(place, brush.reach);
  }

  function pressDown(event: PointerEvent) {
    if (!renderer) return;
    renderer.setShot("orbit");
    // A second finger is there to zoom: what the first one did was not meant.
    if (!event.isPrimary) return cancelStroke();
    const at = event.button === 0 ? placeUnder(event) : null;
    renderer.holdCamera(at !== null);
    ring(at);
    if (at) stroke = { at, start: landHeight(...at, terrainOf(land)) };
  }

  function pressMove(event: PointerEvent) {
    if (!event.isPrimary) return;
    const at = placeUnder(event);
    if (stroke) {
      if (at) stroke.at = at;
    } else if (event.pointerType === "mouse") ring(event.buttons === 0 ? at : null);
  }

  function pressUp() {
    if (!stroke) return;
    stroke = null;
    renderer?.holdCamera(false);
    settle();
  }

  function cancelStroke() {
    if (!stroke) return;
    stroke = null;
    ring(null);
    if (before) show(before);
    before = null;
  }

  function onKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      undo();
    }
  }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="kit maker" data-testid="land-maker">
  <div
    class="stage sculpting"
    bind:this={stage}
    role="application"
    aria-label={words.stage}
    data-testid="land-stage"
    on:pointerdown|capture={pressDown}
    on:pointermove|capture={pressMove}
    on:pointerup|capture={pressUp}
    on:pointercancel|capture={pressUp}
    on:pointerleave={() => !stroke && ring(null)}
  ></div>

  <button class="float" on:click={() => renderer?.setShot("above")}>{words.above}</button>

  <aside class="panel">
    {#if notice}<p class="notice" role="alert">{notice}</p>{/if}
    <h1>{words.title}</h1>
    <p class="aside">{words.hint}</p>

    <div class="segments" role="radiogroup" aria-label={words.tool}>
      {#each TOOLS as tool}
        <label><input class="visually-hidden" type="radio" bind:group={brush.tool} value={tool} data-testid={`tool-${tool}`} />{words[tool]}</label>
      {/each}
    </div>
    <div class="options">
      <label>{words.reach}<input type="range" min="5" max="30" bind:value={brush.reach} style={`--played: ${(brush.reach - 5) * 4}%`} /></label>
      <label>{words.strength}<input type="range" min="1" max="10" bind:value={brush.strength} style={`--played: ${(brush.strength - 1) * 11.1}%`} /></label>
    </div>

    {#if past.length > 0}<button class="link" on:click={undo} data-testid="undo">{words.undo}</button>{/if}

    <div class="options stacked">
      <label>
        {words.width}
        <input
          type="range" {...RADIUS} value={land.radius}
          style={`--played: ${((land.radius - RADIUS.min) / (RADIUS.max - RADIUS.min)) * 100}%`}
          on:input={(event) => mould({ ...land, radius: Number(event.currentTarget.value) })} on:change={settle}
          data-testid="land-width"
        />
      </label>
      <label>
        {words.hills}
        <input
          type="range" {...HEIGHT} step="0.5" value={land.heightScale}
          style={`--played: ${((land.heightScale - HEIGHT.min) / (HEIGHT.max - HEIGHT.min)) * 100}%`}
          on:input={(event) => mould({ ...land, heightScale: Number(event.currentTarget.value) })} on:change={settle}
        />
      </label>
      <button class="link" on:click={() => change({ ...land, seed: Math.floor(Math.random() * 1e6) })}>{words.plants}</button>
    </div>

    <div class="options stacked">
      <label>
        {words.colors}
        <select value={land.stops ? "altitude" : "natural"} on:change={(event) => change({ ...land, stops: event.currentTarget.value === "natural" ? null : FIRST_STOPS })} data-testid="land-colors">
          <option value="natural">{words.natural}</option>
          <option value="altitude">{words.byAltitude}</option>
        </select>
      </label>
      {#if land.stops}
        <div class="altitudes" aria-hidden="true"><span>{words.sea}</span><i style={`background: ${gradient}`}></i><span>{words.summit}</span></div>
        {#each stops as stop, index}
          <div class="altitude">
            <input type="color" value={stop.color} aria-label={words.color(index + 1)} on:input={(event) => changeStop(index, { color: event.currentTarget.value })} on:change={settle} />
            <input type="range" min="0" max="1" step="0.01" value={stop.t} aria-label={words.altitudeOf(index + 1)} style={`--played: ${stop.t * 100}%`} on:input={(event) => changeStop(index, { t: Number(event.currentTarget.value) })} on:change={settle} />
            <button class="round" aria-label={words.removeColor(index + 1)} disabled={stops.length <= 2} on:click={() => change({ ...land, stops: stops.filter((_, i) => i !== index) })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
        {/each}
        <button class="link" on:click={() => change({ ...land, stops: [...stops, { t: 0.5, color: "#ffffff" }] })}>{words.addColor}</button>
      {/if}
    </div>

    <div class="actions pinned">
      <button class="main" on:click={() => navigate("music", "land")} data-testid="grow-here">{words.grow}</button>
    </div>
    <div class="actions">
      <button on:click={() => change(USUAL_LAND)}>{words.startOver}</button>
    </div>
  </aside>
</div>
