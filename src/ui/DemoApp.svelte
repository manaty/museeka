<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { hasKeptIsland } from "../data/keptIsland";
  import { loadOwnIsland, loadScene } from "../data/loadScene";
  import type { InstrumentId, IslandScene, Path3D } from "../core/types";
  import { voicesOf } from "../core/voices";
  import { MuseekaRenderer } from "../graphics/MuseekaRenderer";
  import { glowColorFor, lightOf } from "../graphics/palette";
  import { MuseekaRuntime, type RuntimeMode, type RuntimeSnapshot } from "../runtime/MuseekaRuntime";
  import type { InputDriver } from "../runtime/inputs/InputDriver";
  import { PointerLockDriver } from "../runtime/inputs/PointerLockDriver";
  import { DragLookDriver } from "../runtime/inputs/DragLookDriver";
  import { ClickToGoDriver } from "../runtime/inputs/ClickToGoDriver";
  import { TouchJoystickDriver } from "../runtime/inputs/TouchJoystickDriver";
  import { t, locale, type StringKey } from "./i18n";
  import { nextInvitation, rememberInvitation, type Invitation } from "./invitations";
  import StudioInvitation from "./StudioInvitation.svelte";
  import { formatTime, noteLabel, trackInfo } from "./tracks";
  import Voices from "./Voices.svelte";

  // Set HTML lang so screen readers and CSS selectors get the right locale.
  document.documentElement.lang = locale;

  type Phase = "welcome" | "playing" | "finale";
  type DriverKey = "pointerlock" | "drag" | "click" | "joystick";
  /** Written in the colour its stone lit up in: that of the note, or of the instrument among several. */
  type SungNote = { key: number; name: string; hue: number; voice?: string };

  const baseUrl = import.meta.env.BASE_URL;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const touchPrimary = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const query = new URLSearchParams(window.location.search);
  const debugAvailable = query.has("debug");
  /** The visitor's own island, from the Studio's "Watch full screen". */
  const ownIsland = query.get("island") === "mine" ? loadOwnIsland() : null;

  const SPLASH_MS = 1850;
  /** Lets the camera get under way before the first note. */
  const LEAD_IN_MS = 1500;
  const CAPTION_SECONDS = 9;
  const IDLE_SECONDS = 3.2;
  /** Silence after the last note before the camera pulls back. */
  const FINALE_HOLD_SECONDS = 1.4;
  const AUTO_NEXT_SECONDS = 16;
  /** An invitation to the Studio waits for the title to be read, and is gone before the next piece. */
  const INVITE_AFTER_SECONDS = 4.5;
  const INVITE_SECONDS = 10;

  let host: HTMLDivElement;
  let scene: IslandScene | null = null;
  let runtime: MuseekaRuntime | null = null;
  let renderer: MuseekaRenderer | null = null;
  let snapshot: RuntimeSnapshot | null = null;
  let error = "";

  let phase: Phase = "welcome";
  let mode: RuntimeMode = "path";
  let selectedPathId = "";
  let samplesReady = false;
  let sampleProgress = 0;
  let showSplash = !reducedMotion && !ownIsland;

  let time = 0;
  let playing = false;
  let speed = 1;
  let volume = 0.78;
  let muted = false;
  let debug = false;
  let panel: "none" | "tracks" | "settings" = "none";
  let driverKey: DriverKey = touchPrimary ? "joystick" : "pointerlock";
  let activeDriver: InputDriver | null = null;
  let driverHint = "";

  let sungNotes: SungNote[] = [];
  let noteKey = 0;
  let noteCount = 0;
  let awakeStones = new Set<string>();
  let sungBy: Partial<Record<InstrumentId, number>> = {};

  let caption = "";
  let captionLeft = 0;
  let idleFor = 0;
  let endedFor = 0;
  let finaleFor = 0;
  let invitation: Invitation | null = null;
  let invitationHeld = false;
  let invitationClosed = false;
  let playTimer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  let lastTime = performance.now();

  $: paths = scene?.paths ?? [];
  $: path = paths.find((candidate) => candidate.id === selectedPathId) ?? null;
  $: info = path ? trackInfo(path) : { title: "", composer: "" };
  $: voices = (scene && path ? voicesOf(path, scene.soundObjects) : []).map((voice) => ({ ...voice, color: `#${lightOf(voice.color).getHexString()}` }));
  $: stones = new Map(scene?.soundObjects.map((stone) => [stone.id, stone]));
  $: nextPath = paths.length > 1 ? neighbour(paths, selectedPathId, 1) : null;
  $: invitationLeft = 1 - (finaleFor - INVITE_AFTER_SECONDS) / INVITE_SECONDS;
  $: inviting = phase === "finale" && !invitationClosed && invitationLeft > 0 && invitationLeft <= 1;
  $: if (inviting && invitation) rememberInvitation(invitation);
  $: idle = phase === "playing" && mode === "path" && playing && panel === "none" && idleFor > IDLE_SECONDS;
  $: hasIsland = phase !== "welcome" && hasKeptIsland();
  $: if (error) showSplash = false; // what is under it is the way out

  function neighbour(list: Path3D[], id: string, offset: number): Path3D | null {
    if (list.length === 0) return null;
    const index = list.findIndex((candidate) => candidate.id === id);
    return list[(index + offset + list.length) % list.length];
  }

  onMount(async () => {
    try {
      scene = ownIsland ?? (await loadScene());
    } catch (caught) {
      console.error(caught);
      error = t("error_load");
      return;
    }
    selectedPathId = scene.settings.defaultPathId;
    volume = scene.settings.audio.masterVolume;
    try {
      renderer = new MuseekaRenderer(host, scene, { cinematic: true, reducedMotion });
    } catch (caught) {
      console.error(caught);
      error = t("error_webgl");
      return;
    }
    renderer.setIntroCamera(true);
    runtime = new MuseekaRuntime(scene, { onlySceneInstruments: true });
    runtime
      .prepareAudioSamples((progress) => {
        sampleProgress = progress.percent;
        samplesReady = progress.ready;
      })
      .catch((caught) => {
        console.error(caught);
        error = t("error_load");
      });
    lastTime = performance.now();
    loop(lastTime);
    if (showSplash) setTimeout(() => (showSplash = false), SPLASH_MS);
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    clearTimeout(playTimer);
    detachDriver();
    renderer?.dispose();
    runtime?.dispose();
  });

  function loop(now: number) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    frame = requestAnimationFrame(loop);
    if (!runtime || !renderer) return;

    if (mode === "freefly" && activeDriver) {
      runtime.setFreeFlyInput(activeDriver.consume());
      driverHint = activeDriver.needsUiHint();
    }
    const next = runtime.update(dt);
    renderer.render(next);
    if (debug) snapshot = next;
    playing = next.playing;
    if (mode === "path") time = next.time;
    if (next.notes.length > 0) noteSung(next);

    idleFor += dt;
    if (captionLeft > 0) {
      captionLeft -= dt;
      if (captionLeft <= 0) caption = "";
    }
    if (phase === "playing" && mode === "path") {
      endedFor = !next.playing && next.time >= next.duration ? endedFor + dt : 0;
      if (endedFor > FINALE_HOLD_SECONDS) enterFinale();
    } else if (phase === "finale" && !invitationHeld) {
      finaleFor += Math.min(dt, 0.25); // someone back from another tab finds it where they left it
      if (nextPath && !reducedMotion && finaleFor > AUTO_NEXT_SECONDS) step(1);
    }
  }

  function noteSung(next: RuntimeSnapshot) {
    for (const event of next.notes) {
      noteCount += event.notes.length;
      awakeStones.add(event.objectId);
      const stone = stones.get(event.objectId);
      const singer = stone?.singsFor;
      if (singer) sungBy = { ...sungBy, [singer]: (sungBy[singer] ?? 0) + 1 };
      const label = noteLabel(event.notes[0] ?? "");
      if (label) sungNotes = [...sungNotes.slice(-5), { key: noteKey++, ...label, voice: singer && `#${glowColorFor(stone).getHexString()}` }];
    }
  }

  function say(key: StringKey) {
    caption = t(key);
    captionLeft = CAPTION_SECONDS;
  }

  async function start() {
    if (!runtime || !samplesReady || phase !== "welcome") return;
    await runtime.unlockAudio();
    say(voices.length > 1 ? "caption_flock" : "caption_concept");
    playFromTop();
  }

  /** Resets the piece and flies in; the first note waits for the camera. */
  function playFromTop() {
    if (!runtime || !renderer) return;
    if (mode === "freefly") leaveFreeFly();
    phase = "playing";
    panel = "none";
    idleFor = endedFor = finaleFor = 0;
    noteCount = 0;
    awakeStones = new Set();
    sungNotes = [];
    sungBy = {};
    runtime.setPlaying(false);
    runtime.setPath(selectedPathId);
    renderer.setSelectedPath(selectedPathId);
    renderer.setShot("follow");
    clearTimeout(playTimer);
    playTimer = setTimeout(() => runtime?.setPlaying(true), LEAD_IN_MS);
  }

  function choose(id: string) {
    selectedPathId = id;
    playFromTop();
  }

  function step(offset: number) {
    const target = neighbour(paths, selectedPathId, offset);
    if (target && target.id !== selectedPathId) choose(target.id);
  }

  function enterFinale() {
    phase = "finale";
    finaleFor = 0;
    panel = "none";
    caption = "";
    invitation = nextInvitation();
    invitationHeld = invitationClosed = false;
    renderer?.setShot("finale");
  }

  function togglePlay() {
    clearTimeout(playTimer);
    runtime?.setPlaying(!playing);
  }

  function pause() {
    clearTimeout(playTimer);
    runtime?.setPlaying(false);
  }

  function seek(event: Event) {
    runtime?.seek(Number((event.currentTarget as HTMLInputElement).value));
  }

  function applyVolume() {
    runtime?.setMasterVolume(muted ? 0 : volume);
  }

  function toggleMute() {
    muted = !muted;
    applyVolume();
  }

  function changeVolume() {
    muted = false;
    applyVolume();
  }

  function togglePanel(name: "tracks" | "settings") {
    panel = panel === name ? "none" : name;
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // ─── Free fly ──────────────────────────────────────────────────────────

  function buildDriver(key: DriverKey): InputDriver {
    if (key === "drag") return new DragLookDriver();
    if (key === "click") return new ClickToGoDriver();
    if (key === "joystick") return new TouchJoystickDriver();
    return new PointerLockDriver();
  }

  function attachDriver() {
    if (!renderer || activeDriver) return;
    activeDriver = buildDriver(driverKey);
    activeDriver.attach({
      canvas: renderer.getCanvas(),
      getCameraDirection: () => ({ yaw: runtime?.freeFly.getYaw() ?? 0, pitch: runtime?.freeFly.getPitch() ?? 0 }),
      raycastToTerrain: (x, y) => renderer?.raycastToTerrain(x, y) ?? null
    });
    driverHint = activeDriver.needsUiHint();
  }

  function detachDriver() {
    activeDriver?.detach();
    activeDriver = null;
    driverHint = "";
  }

  function enterFreeFly() {
    if (!runtime || !renderer || phase === "welcome") return;
    clearTimeout(playTimer);
    phase = "playing";
    panel = "none";
    runtime.setMode("freefly", renderer.getFlightStart());
    mode = "freefly";
    renderer.setShot("follow");
    attachDriver();
    say("fly_intro");
    if (driverKey === "pointerlock") {
      // Still inside the click, so the browser allows the lock right away.
      void Promise.resolve(renderer.getCanvas().requestPointerLock?.()).catch(() => {});
    }
  }

  function leaveFreeFly() {
    detachDriver();
    sungBy = {};
    runtime?.setMode("path");
    mode = "path";
  }

  function exitFreeFly() {
    if (path && time >= path.duration) {
      playFromTop();
      return;
    }
    leaveFreeFly();
    runtime?.setPlaying(true);
    idleFor = 0;
  }

  function changeDriver() {
    detachDriver();
    attachDriver();
  }

  function holdVerticalButton(direction: "up" | "down", pressed: boolean) {
    if (activeDriver instanceof ClickToGoDriver) activeDriver.setVerticalButton(direction, pressed);
  }

  // ─── Window events ─────────────────────────────────────────────────────

  function wake() {
    idleFor = 0;
  }

  function onKeydown(event: KeyboardEvent) {
    wake();
    if (phase === "welcome" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("input, select")) return;
    const key = event.key.toLowerCase();
    if (key === "f") return mode === "freefly" ? exitFreeFly() : enterFreeFly();
    if (key === "m") return toggleMute();
    if (key === "escape" && panel !== "none") return void (panel = "none");
    if (key === "escape" && inviting) return void (invitationClosed = true);
    if (mode === "freefly") {
      if (key === "escape") exitFreeFly();
      return;
    }
    if (key === "arrowright") step(1);
    else if (key === "arrowleft") step(-1);
    else if (key === " " && phase === "playing" && !target?.closest("button, a")) {
      event.preventDefault();
      togglePlay();
    }
  }

  function onPointerdown(event: PointerEvent) {
    wake();
    if (panel !== "none" && event.target instanceof Element && !event.target.closest(".popover, .opens-popover")) panel = "none";
  }
</script>

<svelte:head>
  <title>{`${t("island_title")}, ${t("brand")}`}</title>
</svelte:head>

<!-- A browser may keep the page one leaves, and show it again as it was: its music waits. -->
<svelte:window on:keydown={onKeydown} on:pointermove={wake} on:pointerdown={onPointerdown} on:pagehide={pause} />

<main class="demo" class:idle data-phase={phase}>
  <div class="canvas-host" bind:this={host} data-testid="demo-canvas-host"></div>

  {#if error}
    <section class="failure" role="alert">
      <h1>{t("error_title")}</h1>
      <p>{error}</p>
    </section>
  {:else}
    <section class="welcome" class:gone={phase !== "welcome"} class:waiting={showSplash} inert={phase !== "welcome"}>
      <h1>{t("island_title")}</h1>
      <p class="tagline">{t("tagline")}</p>
      <button class="start" on:click={start} disabled={!samplesReady} data-testid="start-button">
        {#if samplesReady}
          {t("start_button")}
        {:else}
          <span class="start-fill" style={`transform: scaleX(${sampleProgress / 100})`}></span>
          <span class="start-text">{t("loading_samples")}</span>
        {/if}
      </button>
      <p class="sound-hint">{t("sound_hint")}</p>
    </section>

    {#if showSplash}
      <section class="manaty-splash" aria-hidden="true">
        <img src="{baseUrl}images/manaty_games.png" alt="" />
      </section>
    {/if}
  {/if}

  <!-- Always in sight, except while flying, and while an invitation takes their place. -->
  <nav class="ways" class:gone={showSplash || mode === "freefly" || inviting} class:leaves={ownIsland}>
    <a class="to-home" href={baseUrl} data-testid="to-home">{t("brand")}</a>
    {#if phase !== "welcome" || ownIsland}
      <a class="to-studio" href="{baseUrl}studio/#/music" data-testid="to-studio">
        {#if ownIsland}
          ← {t("studio_music_title")}
        {:else if hasIsland}
          {t("studio_music_title")}
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {t("create_island")}
        {/if}
      </a>
    {/if}
  </nav>

  {#if caption}
    {#key caption}
      <p class="caption" class:flying={mode === "freefly"} role="status" data-testid="caption">{caption}</p>
    {/key}
  {/if}

  {#if !error && phase === "playing" && mode === "path"}
    {#if voices.length > 1}<Voices {voices} sung={sungBy} />{/if}
    <section class="player" aria-label={t("player_label")} data-testid="player">
      <input
        class="seek"
        type="range"
        min="0"
        max={path?.duration ?? 1}
        step="0.1"
        value={time}
        style={`--played: ${path ? (time / path.duration) * 100 : 0}%`}
        on:input={seek}
        aria-label={t("seek")}
        aria-valuetext={`${formatTime(time)} / ${formatTime(path?.duration ?? 0)}`}
        data-testid="seek"
      />

      <div class="now">
        <button class="now-title opens-popover" on:click={() => togglePanel("tracks")} aria-expanded={panel === "tracks"} aria-label={`${info.title}. ${t("choose_track")}`} data-testid="track-button">
          <strong>{info.title}</strong>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5" /></svg>
        </button>
        <span class="composer">{info.composer}</span>
      </div>

      <div class="transport">
        {#if nextPath}
          <button on:click={() => step(-1)} aria-label={t("previous_track")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="solid" d="M19 5.5v13L9 12Z" /><path d="M6 5.5v13" /></svg>
          </button>
        {/if}
        <button class="play" on:click={togglePlay} aria-label={playing ? t("pause") : t("play")} data-testid="play-toggle">
          {#if playing}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="solid" d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="solid" d="M8 4.8v14.4L19.5 12Z" /></svg>
          {/if}
        </button>
        {#if nextPath}
          <button on:click={() => step(1)} aria-label={t("next_track")} data-testid="next-track">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="solid" d="M5 5.5v13L15 12Z" /><path d="M18 5.5v13" /></svg>
          </button>
        {/if}
      </div>

      <div class="extras">
        <button class="fly" on:click={enterFreeFly} aria-keyshortcuts="F" data-testid="mode-freefly">{t("fly")}{#if !touchPrimary}<kbd>F</kbd>{/if}</button>
        <button on:click={toggleMute} aria-label={muted ? t("unmute") : t("mute")}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path class="solid" d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5Z" />
            {#if muted}<path d="m16 9.5 5 5m0-5-5 5" />{:else}<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" />{/if}
          </svg>
        </button>
        {#if document.fullscreenEnabled}
          <button class="fullscreen" on:click={toggleFullscreen} aria-label={t("fullscreen")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" /></svg>
          </button>
        {/if}
        <button class="opens-popover" on:click={() => togglePanel("settings")} aria-expanded={panel === "settings"} aria-label={t("settings")} data-testid="settings-button">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h9M18 8h2M4 16h2M11 16h9" /><circle cx="15.5" cy="8" r="2.3" /><circle cx="8.5" cy="16" r="2.3" /></svg>
        </button>
      </div>

      {#if panel === "tracks"}
        <ul class="popover tracks" data-testid="track-list">
          {#each paths as candidate (candidate.id)}
            <li>
              <button on:click={() => choose(candidate.id)} aria-current={candidate.id === selectedPathId ? "true" : undefined}>
                <strong>{trackInfo(candidate).title}</strong>
                <span>{trackInfo(candidate).composer}</span>
                <time>{formatTime(candidate.duration)}</time>
              </button>
            </li>
          {/each}
        </ul>
      {:else if panel === "settings"}
        <div class="popover settings">
          <label>
            {t("volume")}
            <input type="range" min="0" max="1" step="0.01" bind:value={volume} on:input={changeVolume} />
          </label>
          <label>
            <span>{t("speed")} <output>{speed.toFixed(2)}×</output></span>
            <input type="range" min="0.5" max="1.5" step="0.05" bind:value={speed} on:input={() => runtime?.setSpeed(speed)} />
          </label>
          {#if debugAvailable}
            <label class="inline">
              <input type="checkbox" bind:checked={debug} on:change={() => renderer?.setDebug(debug)} data-testid="debug-toggle" />
              {t("debug")}
            </label>
          {/if}
          <nav>
            <a href={baseUrl}>{t("all_tools")}</a>
            <a href="https://github.com/manaty/museeka" target="_blank" rel="noopener noreferrer">{t("github")}</a>
          </nav>
        </div>
      {/if}
    </section>
  {/if}

  {#if !error && phase === "playing"}
    <div class="sung" class:flying={mode === "freefly"} aria-hidden="true">
      {#each sungNotes as note (note.key)}
        <span style={`--hue: ${note.hue};${note.voice ? ` --voice: ${note.voice}` : ""}`}>{note.name}</span>
      {/each}
    </div>
  {/if}

  {#if mode === "freefly"}
    <section class="flight" aria-label={t("fly")} data-testid="flight">
      <button class="back" on:click={exitFreeFly} aria-keyshortcuts="F" data-testid="mode-path">{t("fly_exit")}{#if !touchPrimary}<kbd>F</kbd>{/if}</button>
      <label>
        <span class="visually-hidden">{t("controls_label")}</span>
        <select bind:value={driverKey} on:change={changeDriver} data-testid="driver-select">
          <option value="pointerlock">{t("driver_fps")}</option>
          <option value="drag">{t("driver_drag")}</option>
          <option value="joystick">{t("driver_joystick")}</option>
          <option value="click">{t("driver_click")}</option>
        </select>
      </label>
      {#if driverKey === "click"}
        <div class="vertical">
          <button aria-label={t("rise")} on:pointerdown={() => holdVerticalButton("up", true)} on:pointerup={() => holdVerticalButton("up", false)} on:pointerleave={() => holdVerticalButton("up", false)}>▲</button>
          <button aria-label={t("descend")} on:pointerdown={() => holdVerticalButton("down", true)} on:pointerup={() => holdVerticalButton("down", false)} on:pointerleave={() => holdVerticalButton("down", false)}>▼</button>
        </div>
      {/if}
      {#if driverHint}
        <p data-testid="driver-hint">{t(driverHint as StringKey)}</p>
      {/if}
    </section>
  {/if}

  {#if phase === "finale"}
    <section class="finale" data-testid="finale">
      <p class="finale-kicker">{t("finale_kicker")}</p>
      <h2>{info.title}</h2>
      <p class="finale-stats">{noteCount} {t("finale_notes")}, {awakeStones.size} {t("finale_stones")}</p>
      {#if voices.length > 1}<Voices {voices} sung={{}} />{/if}
      <div class="finale-actions">
        {#if nextPath}
          <button class="next" on:click={() => step(1)} data-testid="finale-next">
            {#if !reducedMotion}<span class="next-fill" style={`transform: scaleX(${Math.min(1, finaleFor / AUTO_NEXT_SECONDS)})`}></span>{/if}
            <span>{t("finale_next")}{locale === "fr" ? " :" : ":"} {trackInfo(nextPath).title}</span>
          </button>
        {/if}
        <button on:click={playFromTop}>{t("replay")}</button>
        <button on:click={enterFreeFly}>{t("fly")}</button>
      </div>
      {#if invitation}
        <StudioInvitation {invitation} shown={inviting} left={invitationLeft} bind:held={invitationHeld} onClose={() => (invitationClosed = true)} />
      {/if}
    </section>
  {/if}

  {#if debug && snapshot}
    <aside class="debug-panel" data-testid="debug-panel">
      <b>{mode === "freefly" ? "vol libre" : `${snapshot.time.toFixed(1)} / ${snapshot.duration.toFixed(1)}s`}</b>
      <span>position {snapshot.player.position.map((value) => value.toFixed(1)).join(", ")}</span>
      <span>vitesse {snapshot.player.speed.toFixed(2)}</span>
      <span>objets actifs {snapshot.activeObjects.length}</span>
      <span>{snapshot.recentTriggers.slice(0, 3).join(" · ")}</span>
    </aside>
  {/if}
</main>
