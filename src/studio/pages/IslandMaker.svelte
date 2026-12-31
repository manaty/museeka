<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { allowSound } from "../../audio/AudioEngine";
  import type { InstrumentId, IslandScene, SoundObject, SoundObjectVisual, Terrain, Vec3 } from "../../core/types";
  import { voicesOf } from "../../core/voices";
  import { MuseekaRenderer, RISE_SECONDS } from "../../graphics/MuseekaRenderer";
  import { extractMelodyCandidates } from "../../melody/extraction/extractor";
  import { parseMidiFile } from "../../music/midi";
  import { MuseekaRuntime } from "../../runtime/MuseekaRuntime";
  import { t } from "../../ui/i18n";
  import { instrumentName } from "../../ui/names";
  import { formatTime, noteLabel, trackInfo } from "../../ui/tracks";
  import { isSound } from "../hearing/ear";
  import Listening from "../hearing/Listening.svelte";
  import { notesOf, placeOf, type Problem, type SongCheck } from "../island/check";
  import { changeStone, lookAlike, moveStone, removeStone, standAt, voiced } from "../island/edits";
  import { keepCreation, loadCreation, readIsland, writeIsland } from "../island/files";
  import { firefliesFor, type Creation, type Recipe } from "../island/grow";
  import { checkInBackground, growInBackground, type Job } from "../island/jobs";
  import SongPicker from "../island/SongPicker.svelte";
  import StoneCard from "../island/StoneCard.svelte";
  import VoiceList from "../island/VoiceList.svelte";
  import { words } from "../island/words";
  import { loadLooks } from "../instruments/looks";
  import { loadLand, terrainOf, USUAL_LAND } from "../land/land";
  import "../kit.css";
  import "../maker.css";
  import { readSubject } from "../router";
  import { AT_REST, bareIsland, onStage } from "../stage";
  import { downloadText, listAllMidis, makeMidiId, MidiStorageQuotaError, saveMidi, type StoredMidi } from "../storage";

  type Phase = "choose" | "growing" | "ready";
  /** A press on the island: it may turn the camera, touch a stone or drag one. */
  type Press = { x: number; y: number; stone: string | null; moving: boolean; spot: Vec3 | null };

  /** The land from the Scene page; someone who sculpted one will want to use it. */
  const ownLand = loadLand();
  const LEAD_IN_MS = 1500;
  const SHOWN_PROBLEMS = 6;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  let stage: HTMLDivElement;
  let renderer: MuseekaRenderer | null = null;
  let runtime: MuseekaRuntime | null = null;
  let frame = 0;
  let lastTime = performance.now();

  let phase: Phase = "choose";
  let library: StoredMidi[] = [];
  let recipe: Recipe = { songs: [], length: 90, sound: "original", seed: USUAL_LAND.seed };
  let onOwnLand = ownLand !== null;
  let creation: Creation | null = null;
  let past: IslandScene[] = [];
  let checks: Record<string, SongCheck> | null = null;
  let growth: Job<Creation> | null = null;
  let checking: Job<Record<string, SongCheck>> | null = null;
  let progress = 0;
  /** How many learn to fly on the island being grown. */
  let learners = 1;
  let notice = "";

  let songId = "";
  let time = 0;
  let playing = false;
  let following = false;
  let playTimer: ReturnType<typeof setTimeout> | undefined;
  let keepTimer: ReturnType<typeof setTimeout> | undefined;

  let selectedId: string | null = null;
  let press: Press | null = null;
  let hover: { x: number; y: number; stone: SoundObject } | null = null;
  let dropping = false;
  /** Recordings waiting to be heard, the first one first. */
  let toHear: File[] = [];

  $: scene = creation?.scene ?? null;
  $: song = scene?.paths.find(({ id }) => id === songId) ?? null;
  $: selected = scene?.soundObjects.find(({ id }) => id === selectedId) ?? null;
  $: voices = scene && song ? voicesOf(song, scene.soundObjects) : [];
  $: check = checks?.[songId] ?? null;
  $: usedBy = check ? Object.keys(check.visits) : [];
  $: shared = usedBy.filter((stone) => Object.values(checks ?? {}).filter(({ visits }) => visits[stone]).length > 1).length;

  onMount(() => {
    try {
      renderer = new MuseekaRenderer(stage, bareIsland(landToGrowOn()), { cinematic: true, reducedMotion });
    } catch (caught) {
      console.error(caught);
      notice = t("error_webgl");
      return;
    }
    renderer.setShot("intro");
    const kept = loadCreation();
    if (kept) void open(kept);
    const asked = readSubject();
    if (asked) phase = "choose";
    void listAllMidis()
      .then((all) => {
        library = all;
        const known = [asked ?? "", ...(kept?.recipe.songs ?? [])].filter((id) => all.some((midi) => midi.id === id));
        recipe = { ...(kept?.recipe ?? recipe), songs: asked && known.includes(asked) ? [asked] : known.length > 0 ? known : all.slice(0, 1).map(({ id }) => id) };
        // Whoever composed a piece chose its instruments.
        if (all.find(({ id }) => id === asked)?.composed) recipe = { ...recipe, sound: "original" };
      })
      .catch(() => (notice = t("error_load")));
    frame = requestAnimationFrame(loop);
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    clearTimeout(playTimer);
    if (keepTimer) keepNow();
    growth?.cancel();
    checking?.cancel();
    runtime?.dispose();
    renderer?.dispose();
  });

  function loop(now: number) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    frame = requestAnimationFrame(loop);
    const snapshot = runtime?.update(dt) ?? AT_REST;
    if (toHear.length === 0) renderer?.render(snapshot); // nothing to see behind a song being heard
    if (playing && !snapshot.playing && snapshot.time >= snapshot.duration) {
      following = false;
      renderer?.setShot("finale");
    }
    ({ time, playing } = snapshot);
  }

  // ─── Growing ───────────────────────────────────────────────────────────

  async function grow() {
    if (!renderer) return;
    void allowSound();
    const songs = recipe.songs.flatMap((id) => {
      const midi = library.find((candidate) => candidate.id === id);
      return midi ? { ...midi.score, id: midi.track ?? `path_${midi.id}` } : [];
    });
    stop();
    select(null);
    learners = firefliesFor(songs, recipe);
    phase = "growing";
    notice = "";
    progress = 0;
    const terrain = landToGrowOn();
    renderer.setIsland(bareIsland(terrain));
    renderer.setShot("intro");
    growth = growInBackground({ songs, recipe, terrain, looks: loadLooks() }, (share) => (progress = share));
    try {
      await open(await growth.done, true);
    } catch (caught) {
      console.error(caught);
      notice = words.failed;
      stopGrowing();
    }
  }

  function stopGrowing() {
    growth?.cancel();
    growth = null;
    phase = "choose";
    if (creation) renderer?.setIsland(creation.scene);
  }

  function landToGrowOn(): Terrain {
    if (ownLand && onOwnLand) return terrainOf(ownLand);
    const { relief: _flat, ...usual } = terrainOf({ ...USUAL_LAND, seed: recipe.seed });
    return usual;
  }

  function toggleLand() {
    onOwnLand = !onOwnLand;
    if (!creation) renderer?.setIsland(bareIsland(landToGrowOn()));
  }

  function growAnother() {
    recipe = { ...recipe, seed: Math.floor(Math.random() * 1e6) };
    void grow();
  }

  /** Puts an island on stage. A new one rises from the ground, then plays itself. */
  async function open(next: Creation, isNew = false) {
    if (!renderer) return;
    stop();
    runtime?.dispose();
    creation = next;
    past = [];
    checks = null;
    select(null);
    songId = next.scene.settings.defaultPathId;
    runtime = new MuseekaRuntime(next.scene, { onlySceneInstruments: true });
    renderer.setIsland(next.scene);
    renderer.setShot("intro");
    phase = "ready";
    recheck();
    const samples = runtime.prepareAudioSamples().catch(() => void (notice = t("error_load")));
    if (!isNew) return;
    keepSoon();
    renderer.raiseStones();
    await Promise.all([samples, new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : RISE_SECONDS * 1000))]);
    if (creation === next && phase === "ready" && !following) void play();
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  async function play() {
    if (!runtime || !renderer || !song) return;
    clearTimeout(playTimer);
    await runtime.unlockAudio();
    if (time >= song.duration) rewind();
    const wait = time > 0 || following || reducedMotion ? 0 : LEAD_IN_MS; // let the camera get there first
    follow();
    playTimer = setTimeout(() => runtime?.setPlaying(true), wait);
  }

  function follow() {
    following = true;
    renderer?.setShot("follow");
  }

  function stop() {
    clearTimeout(playTimer);
    runtime?.setPlaying(false);
    following = false;
  }

  function togglePlay() {
    if (!playing) return void play();
    stop();
    renderer?.setShot("orbit");
  }

  function rewind() {
    runtime?.restart();
    renderer?.restartSong();
    time = 0;
  }

  function chooseSong(id: string) {
    stop();
    songId = id;
    runtime?.setPath(id);
    renderer?.setSelectedPath(id);
    time = 0;
    void play();
  }

  /** Stops a second before something goes wrong and looks at the place, so that play tells the rest. */
  function goTo(problem: Problem) {
    if (!scene || !song) return;
    stop();
    runtime?.seek(Math.max(0, problem.time - 1));
    renderer?.setShot("orbit");
    select(problem.stone ?? null);
    renderer?.lookAt(placeOf(problem, song, scene.soundObjects));
  }

  function select(id: string | null) {
    selectedId = id;
    renderer?.select(id);
  }

  async function listen(id: string) {
    await runtime?.unlockAudio();
    runtime?.sing(id);
  }

  // ─── Editing ───────────────────────────────────────────────────────────

  function edit(change: (scene: IslandScene) => IslandScene) {
    if (!creation) return;
    past = [...past.slice(-49), creation.scene];
    show(change(creation.scene));
  }

  function undo() {
    const before = past[past.length - 1];
    if (!before) return;
    past = past.slice(0, -1);
    show(before);
  }

  function show(next: IslandScene) {
    if (!creation) return;
    const { paths } = creation.scene;
    creation = { ...creation, scene: next };
    if (!next.soundObjects.some(({ id }) => id === selectedId)) select(null);
    renderer?.setStones(next.soundObjects);
    if (next.paths !== paths) renderer?.setFlights(next.paths);
    runtime?.setScene(next);
    recheck();
    keepSoon();
  }

  function restyle(look: Partial<SoundObjectVisual>) {
    if (selected) edit((scene) => changeStone(scene, selected.id, (stone) => ({ ...stone, visual: { ...stone.visual, ...look } })));
  }

  function restyleLikewise() {
    if (!selected) return;
    const model = selected;
    edit((scene) => ({ ...scene, soundObjects: scene.soundObjects.map((stone) => (lookAlike(model, stone) ? { ...stone, visual: model.visual } : stone)) }));
  }

  async function revoice(instrument: InstrumentId) {
    if (!selected) return;
    const { id } = selected;
    edit((scene) => changeStone(scene, id, (stone) => ({ ...stone, audio: voiced(stone.audio, instrument) })));
    try {
      await runtime?.prepareInstrument(instrument);
      void listen(id);
    } catch (caught) {
      console.error(caught);
      notice = t("error_load");
    }
  }

  function recheck() {
    checking?.cancel();
    if (!creation) return;
    const job = checkInBackground(creation);
    checking = job;
    job.done
      .then((result) => (checks = result))
      .catch(console.error)
      .finally(() => {
        if (checking === job) checking = null;
      });
  }

  function keepSoon() {
    clearTimeout(keepTimer);
    keepTimer = setTimeout(keepNow, 500);
  }

  function keepNow() {
    clearTimeout(keepTimer);
    keepTimer = undefined;
    if (creation && !keepCreation(onSong(creation))) notice = words.noRoom;
  }

  /** The island as it will be opened again: on the song being looked at. */
  function onSong(made: Creation): Creation {
    return { ...made, scene: { ...made.scene, settings: { ...made.scene.settings, defaultPathId: songId } } };
  }

  // ─── Files ─────────────────────────────────────────────────────────────

  async function takeFiles(files: File[]) {
    notice = "";
    for (const file of files) {
      try {
        if (/\.json$/i.test(file.name)) {
          const opened = readIsland(JSON.parse(await file.text()));
          await open(opened);
          recipe = opened.recipe;
          keepSoon();
          continue;
        }
        if (isSound(file)) {
          stop();
          toHear = [...toHear, file];
          continue;
        }
        const score = await parseMidiFile(file);
        if (score.events.length === 0) {
          notice = words.noNotes(file.name);
          continue;
        }
        const id = makeMidiId();
        addSong({ id, fileName: file.name, importedAt: Date.now(), score, melodyCandidates: extractMelodyCandidates(score, id) });
      } catch {
        notice = words.badFile(file.name);
      }
    }
  }

  function addSong(midi: StoredMidi) {
    library = [...library, midi];
    recipe = { ...recipe, songs: [midi.id] };
    phase = "choose";
    try {
      saveMidi(midi);
    } catch (caught) {
      if (!(caught instanceof MidiStorageQuotaError)) throw caught;
      notice = words.noRoomForSong(midi.fileName);
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dropping = false;
    if (phase !== "growing" && toHear.length === 0) void takeFiles([...(event.dataTransfer?.files ?? [])]);
  }

  function download() {
    if (!creation) return;
    const name = creation.scene.paths.map((path) => trackInfo(path).title).join(" + ");
    downloadText(`${name.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 80).trim() || "museeka"}.museeka.json`, writeIsland(onSong(creation)));
  }

  // ─── Pointer and keys ──────────────────────────────────────────────────

  function pressDown(event: PointerEvent) {
    if (!renderer || phase === "growing") return;
    hover = null;
    following = false;
    renderer.setShot("orbit");
    if (!event.isPrimary) return letGo(); // a second finger is there to zoom
    if (event.button !== 0) return;
    const stone = phase === "ready" ? renderer.pick(...onStage(event, stage)) : null;
    press = { x: event.clientX, y: event.clientY, stone, moving: false, spot: null };
    renderer.holdCamera(stone !== null && stone === selectedId);
  }

  /** Drops the stone being dragged back where it stood. */
  function letGo() {
    if (press?.spot && selected) renderer?.moveStone(selected.id, selected.transform.position);
    press = null;
  }

  function pressMove(event: PointerEvent) {
    if (!renderer || !event.isPrimary) return;
    if (!press) {
      const id = event.pointerType === "mouse" && phase === "ready" && !playing ? renderer.pick(...onStage(event, stage)) : null;
      const stone = id ? scene?.soundObjects.find((candidate) => candidate.id === id) : null;
      const { left, top } = stage.getBoundingClientRect();
      hover = stone ? { x: event.clientX - left, y: event.clientY - top, stone } : null;
      return;
    }
    press.moving ||= Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6;
    if (!press.moving || !scene || !selected || press.stone !== selected.id) return;
    const ground = renderer.raycastToTerrain(...onStage(event, stage));
    const spot = ground && standAt(scene, selected, ground[0], ground[2]);
    if (!spot) return;
    press.spot = spot;
    renderer.moveStone(selected.id, spot);
  }

  function pressUp() {
    if (!press) return;
    const { stone, spot, moving } = press;
    press = null;
    renderer?.holdCamera(false);
    if (stone && spot) return edit((scene) => moveStone(scene, stone, spot));
    if (moving || phase !== "ready") return;
    select(stone);
    if (stone && !playing) void listen(stone);
  }

  function onKeydown(event: KeyboardEvent) {
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (phase !== "ready" || target?.closest("input:not([type=range]), select")) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === "z") {
      event.preventDefault();
      undo();
    } else if (event.ctrlKey || event.metaKey || event.altKey) return;
    else if (key === " " && !target?.closest("button, a, label")) {
      event.preventDefault();
      togglePlay();
    } else if (key === "escape") select(null);
    else if ((key === "delete" || key === "backspace") && selectedId) edit((scene) => removeStone(scene, selectedId!));
  }

  const names = (notes: string[]) => [...new Set(notes.flatMap((note) => noteLabel(note)?.name ?? []))].join(" ") || words.drum;
</script>

<svelte:window
  on:keydown={onKeydown}
  on:dragover|preventDefault={() => (dropping = phase !== "growing" && toHear.length === 0)}
  on:dragleave={(event) => event.relatedTarget === null && (dropping = false)}
  on:drop={drop}
/>

<div class="kit maker" data-phase={phase} data-testid="island-maker">
  <div
    class="stage"
    class:touching={hover}
    bind:this={stage}
    role="application"
    aria-label={words.stage}
    on:pointerdown|capture={pressDown}
    on:pointermove|capture={pressMove}
    on:pointerup|capture={pressUp}
    on:pointercancel|capture={pressUp}
    on:pointerleave={() => (hover = null)}
  ></div>

  {#if hover}
    <p class="hover" style={`left: ${hover.x}px; top: ${hover.y}px`} aria-hidden="true">{names(notesOf(hover.stone.audio))}</p>
  {/if}

  {#if phase === "ready" && song}
    <div class="transport" data-testid="transport">
      <button class="round solid" on:click={togglePlay} aria-label={playing ? t("pause") : t("play")} data-testid="play">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
      </button>
      <button class="round" on:click={rewind} aria-label={words.restart}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.5v13M19 5.5v13L9 12Z" /></svg>
      </button>
      <input type="range" min="0" max={song.duration} step="0.1" value={time} style={`--played: ${(time / song.duration) * 100}%`} on:input={(event) => runtime?.seek(Number(event.currentTarget.value))} aria-label={t("seek")} />
      <time>{formatTime(time)} / {formatTime(song.duration)}</time>
      {#if playing && !following}<button on:click={follow}>{words.follow(voices.length)}</button>{/if}
    </div>
  {/if}

  <aside class="panel">
    {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

    {#if phase === "growing"}
      <h1>{words.growing}</h1>
      <p class="aside">{words.growingHint(learners)}</p>
      <div class="growth" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin="0" aria-valuemax="100"><span style={`transform: scaleX(${progress})`}></span></div>
      <div class="actions"><button on:click={stopGrowing}>{words.cancel}</button></div>
    {:else if phase === "choose"}
      <SongPicker {library} bind:recipe ownLand={ownLand && { chosen: onOwnLand, toggle: toggleLand }} onGrow={grow} onFiles={takeFiles} onBack={creation ? () => (phase = "ready") : null} />
    {:else if scene && song}
      <h1>{trackInfo(song).title}</h1>
      {#if scene.paths.length > 1}
        <nav class="switcher" aria-label={words.songs}>
          {#each scene.paths.filter(({ id }) => id !== songId) as other (other.id)}
            <button on:click={() => chooseSong(other.id)}>{trackInfo(other).title}</button>
          {/each}
        </nav>
      {/if}

      <div class="verdict" role="status" data-testid="verdict" data-state={check ? (check.problems.length === 0 ? "good" : "off") : "checking"}>
        {#if !check}
          <p>{words.checking}</p>
        {:else}
          <p>
            <strong>{check.problems.length === 0 ? words.allInPlace(check.expected) : words.partlyInPlace(check.inPlace, check.expected)}</strong>
            {words.stones(usedBy.length, shared)}
          </p>
          {#if check.problems.length > 0}
            <ul>
              {#each check.problems.slice(0, SHOWN_PROBLEMS) as problem}
                <li><button on:click={() => goTo(problem)}><time>{formatTime(problem.time)}</time>{names(problem.notes)}{#if song.instrument}<small>{instrumentName(problem.instrument)}</small>{/if} <em>{words[problem.kind]}</em></button></li>
              {/each}
            </ul>
            {#if check.problems.length > SHOWN_PROBLEMS}<p class="aside">{words.andMore(check.problems.length - SHOWN_PROBLEMS)}</p>{/if}
          {/if}
        {/if}
      </div>

      {#if past.length > 0}<button class="link" on:click={undo} data-testid="undo">{words.undo}</button>{/if}

      {#if selected}
        <StoneCard
          stone={selected}
          visits={check ? (check.visits[selected.id] ?? 0) : null}
          onListen={() => listen(selected.id)}
          onLook={restyle}
          onLikewise={restyleLikewise}
          onVoice={revoice}
          onRemove={() => edit((scene) => removeStone(scene, selected.id))}
          onClose={() => select(null)}
        />
      {:else}
        {#if voices.length > 1}<VoiceList {voices} />{/if}
        <p class="aside">{words.touchStone}</p>
      {/if}

      <div class="actions">
        <a class="main" href="../?island=mine" on:click={keepNow} data-testid="watch">{words.watch}</a>
        <div class="pair">
          <button on:click={() => { stop(); phase = "choose"; }} data-testid="change-songs">{words.changeSongs}</button>
          <button on:click={growAnother} disabled={recipe.songs.length === 0}>{words.another}</button>
        </div>
        <button class="link" on:click={download} data-testid="download">{words.download}</button>
      </div>
    {/if}
  </aside>

  {#if dropping}<p class="dropping" aria-hidden="true">{words.dropNow}</p>{/if}
</div>

{#each toHear.slice(0, 1) as file (file)}
  <Listening
    {file}
    onKeep={(midi) => {
      toHear = toHear.slice(1);
      addSong(midi);
      recipe = { ...recipe, sound: "original" }; // its instruments were just chosen
    }}
    onClose={() => (toHear = toHear.slice(1))}
  />
{/each}
