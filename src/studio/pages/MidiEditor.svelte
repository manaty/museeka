<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { MusicEventKind } from "../../core/types";
  import { soundOf } from "../../generation/stops";
  import { melodyHash } from "../../melody/analysis/snapshot";
  import { saveUserCorpusRecord } from "../../melody/corpus/storage";
  import { extractMelodyCandidates, type MelodyExtractionCandidate } from "../../melody/extraction/extractor";
  import { parseMidiFile } from "../../music/midi";
  import { youtubeLink } from "../../music/youtube";
  import { t } from "../../ui/i18n";
  import { instrumentName } from "../../ui/names";
  import { formatTime, trackInfo } from "../../ui/tracks";
  import { isSound, SONG_FILES } from "../hearing/ear";
  import DropZone from "../hearing/DropZone.svelte";
  import Recordings from "../hearing/Recordings.svelte";
  import { Tape } from "../hearing/tape";
  import VideoLink from "../hearing/VideoLink.svelte";
  import { createListener } from "../instruments/listen";
  import "../kit.css";
  import "../midi/midi.css";
  import { instrumentsOf, melodyEvents, rollFrame, rollNotes } from "../midi/roll";
  import { midiSources } from "../midi/sources";
  import { words } from "../midi/words";
  import { navigate } from "../router";
  import { deleteMidi, listAllMidis, makeMidiId, MidiStorageQuotaError, saveMidi, type StoredMidi } from "../storage";

  const COLORS: Record<MusicEventKind, string> = { note: "#ffd98a", chord: "#9be9ff", phrase: "#b7a8ff", drone: "#ff9fb0", percussion: "#ff9a5a" };
  const SHOWN_MELODIES = 8;

  const listener = createListener();
  let library: StoredMidi[] = [];
  let selectedId: string | null = null;
  let notice = "";
  let corpusNotice = "";
  /** Recordings waiting to be heard, the first one first. */
  let toHear: Array<File | Tape> = [];

  /** The melody being listened to on its own, if not the whole song. */
  let alone: MelodyExtractionCandidate | null = null;
  let time = 0;
  let playing = false;
  let loading = false;
  let frame = 0;
  let lastTime = 0;
  let showEvents = false;

  $: selected = library.find(({ id }) => id === selectedId) ?? null;
  $: video = selected?.score.youtubeUrl && youtubeLink(selected.score.youtubeUrl);
  $: events = alone ? melodyEvents(alone) : (selected?.score.events ?? []);
  $: notes = rollNotes(events);
  $: ({ duration, lowest, span } = rollFrame(notes));
  $: kinds = (Object.keys(COLORS) as MusicEventKind[])
    .map((kind) => ({ kind, count: events.filter((event) => event.kind === kind).length }))
    .filter(({ count }) => count > 0);
  $: bars = kinds.map(({ kind }) => ({
    kind,
    d: notes.filter((note) => note.kind === kind).map((note) => `M${note.time.toFixed(3)} ${lowest + span - note.midi}h${note.duration.toFixed(3)}v.8h${(-note.duration).toFixed(3)}z`).join("")
  }));
  $: sounding = playing ? notes.filter((note) => note.time <= time && time < note.time + note.duration) : [];

  const titleOf = ({ id, track, score, fileName }: StoredMidi) => trackInfo({ id: track ?? id, name: score.name || fileName });

  onMount(async () => {
    try {
      library = await listAllMidis();
      selectedId ??= library[0]?.id ?? null;
    } catch (caught) {
      console.error(caught);
      notice = words.noLibrary;
    }
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    listener.dispose();
  });

  // ─── Library ───────────────────────────────────────────────────────────

  function choose(id: string | null) {
    rewind();
    alone = null;
    selectedId = id;
    corpusNotice = "";
  }

  function pickFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    void takeFiles([...(input.files ?? [])]);
    input.value = "";
  }

  async function takeFiles(files: File[]) {
    notice = "";
    for (const file of files) {
      if (isSound(file)) {
        toListen(file);
        continue;
      }
      try {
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

  function toListen(song: File | Tape) {
    pause();
    if (song instanceof Tape && toHear.length > 0) return song.end(); // nobody would see it listen, behind another song
    toHear = [...toHear, song];
  }

  function addSong(midi: StoredMidi) {
    library = [...library, midi];
    choose(midi.id);
    try {
      saveMidi(midi);
    } catch (caught) {
      if (!(caught instanceof MidiStorageQuotaError)) throw caught;
      notice = words.noRoom(midi.fileName);
    }
  }

  function remove(id: string) {
    deleteMidi(id);
    library = library.filter((midi) => midi.id !== id);
    if (selectedId === id) choose(library[0]?.id ?? null);
  }

  // ─── Listening ─────────────────────────────────────────────────────────

  async function play() {
    notice = "";
    loading = true;
    try {
      await listener.prepare(instrumentsOf(events));
    } catch (caught) {
      console.error(caught);
      notice = words.noSound;
      return;
    } finally {
      loading = false;
    }
    if (toHear.length > 0) return;
    if (time >= duration) time = 0;
    listener.hush(false);
    playing = true;
    lastTime = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function pause() {
    playing = false;
    listener.hush(true);
    cancelAnimationFrame(frame);
  }

  function rewind() {
    pause();
    time = 0;
  }

  function tick(now: number) {
    const before = time;
    time = before + Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    for (const event of events) {
      if (event.time >= before && event.time < time) listener.sound(soundOf(event).audio, time - event.time);
    }
    if (time >= duration) playing = false;
    else frame = requestAnimationFrame(tick);
  }

  function hear(candidate: MelodyExtractionCandidate | null) {
    rewind();
    alone = candidate;
    void Promise.resolve().then(play); // once the new notes are in place
  }

  // ─── Melodies ──────────────────────────────────────────────────────────

  function addToCorpus(candidate: MelodyExtractionCandidate) {
    if (!selected) return;
    const hash = melodyHash(candidate.melody);
    const title = `${selected.score.name || selected.fileName} — ${candidate.trackName}`;
    saveUserCorpusRecord({
      melody: { ...candidate.melody, name: title },
      entry: {
        id: `imported_${selected.id}_track_${candidate.sourceTrackIndex}_${hash}`,
        title,
        genres: ["imported"],
        sourceKind: "imported",
        license: "User supplied — verify redistribution rights",
        sourceHash: selected.id,
        melodyId: candidate.melody.id,
        melodyHash: hash,
        extraction: { method: "algorithm", trackIndex: candidate.sourceTrackIndex, extractorVersion: candidate.extractor.version }
      }
    });
    corpusNotice = words.inCorpus(candidate.trackName);
  }

  const percent = (share: number) => Math.round(share * 100);
</script>

<svelte:window on:pagehide={pause} />

<section class="kit midi">
  <header>
    <h1>{t("studio_midi_title")}</h1>
    <p>{words.lead}</p>
  </header>
  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

  <div class="desk">
    <aside>
      <label class="main">
        {words.add}
        <input class="visually-hidden" type="file" accept={SONG_FILES} multiple on:change={pickFiles} data-testid="midi-file" />
      </label>
      <VideoLink onAsk={pause} onTape={toListen} />
      <ul class="library" aria-label={words.library} data-testid="midi-library">
        {#each library as midi (midi.id)}
          {@const { title, composer } = titleOf(midi)}
          <li class:chosen={midi.id === selectedId}>
            <button on:click={() => choose(midi.id)} aria-pressed={midi.id === selectedId}>
              <span><strong>{title}</strong><small>{composer || (midi.composed ? words.composed : words.added(midi.importedAt))}</small></span>
              <time>{formatTime(midi.score.duration)}</time>
            </button>
            {#if !midi.builtin && !midi.composed}
              <button class="round" on:click={() => remove(midi.id)} aria-label={words.remove(title)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      <details>
        <summary>{words.where}</summary>
        <p class="aside">{words.whereHint}</p>
        <ul class="sources">
          {#each midiSources as { name, url, license, description }}
            <li><a href={url} target="_blank" rel="noopener noreferrer">{name}</a> <small>{license}. {description}</small></li>
          {/each}
        </ul>
      </details>
    </aside>

    {#if selected}
      <article>
        <header>
          <h2>{titleOf(selected).title}</h2>
          {#if video}
            <a class="link" href={video} target="_blank" rel="noopener noreferrer" data-testid="midi-youtube">YouTube ↗</a>
          {/if}
          {#if selected.composed}<button on:click={() => navigate("compose", selected.id)}>{words.rewrite}</button>{/if}
          <button class="main" on:click={() => navigate("music", selected.id)} data-testid="midi-to-island">{words.grow}</button>
        </header>

        <div class="player">
          <button class="round solid" on:click={playing ? pause : play} disabled={loading} aria-label={playing ? t("pause") : t("play")} data-testid="midi-play">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
          </button>
          <button class="round" on:click={rewind} aria-label={words.restart}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.5v13M19 5.5v13L9 12Z" /></svg>
          </button>
          <span>{alone ? alone.trackName : words.wholeSong}</span>
          {#if alone}<button class="link" on:click={() => hear(null)}>{words.wholeSong}</button>{/if}
          <time>{loading ? words.loading : `${formatTime(time)} / ${formatTime(duration)}`}</time>
        </div>

        <div class="roll">
          <!-- Two layers, so that following the music does not redraw every note. -->
          <svg viewBox={`0 0 ${duration} ${span}`} preserveAspectRatio="none" aria-hidden="true" class="written" class:dim={playing}>
            {#each bars as { kind, d }}<path {d} fill={COLORS[kind]} />{/each}
          </svg>
          <svg viewBox={`0 0 ${duration} ${span}`} preserveAspectRatio="none" aria-hidden="true">
            {#each sounding as note}<rect x={note.time} y={lowest + span - note.midi} width={note.duration} height=".8" fill={COLORS[note.kind]} />{/each}
            <line x1={time} x2={time} y1="0" y2={span} />
          </svg>
          <input type="range" min="0" max={duration} step="0.05" value={time} on:input={(event) => (time = Number(event.currentTarget.value))} aria-label={t("seek")} data-testid="midi-seek" />
        </div>
        <ul class="legend">
          {#each kinds as { kind, count }}<li style={`--kind: ${COLORS[kind]}`}>{count} {words.kinds[kind](count)}</li>{/each}
        </ul>

        <section>
          <h3>{words.melodies}</h3>
          {#if selected.melodyCandidates?.length}
            <p class="aside">{words.melodiesHint}</p>
            <ol class="melodies">
              {#each selected.melodyCandidates.slice(0, SHOWN_MELODIES) as candidate (candidate.id)}
                {@const { confidence, monophonyRatio, extractedNotes, pitchRange } = candidate.metrics}
                <li class:chosen={alone?.id === candidate.id}>
                  <div>
                    <strong>{candidate.trackName}</strong>
                    <p>{words.candidate(percent(confidence), percent(monophonyRatio), extractedNotes, pitchRange)}</p>
                    <small>{words.origin(candidate.sourceTrackIndex + 1, `${candidate.extractor.id} ${candidate.extractor.version}`)}</small>
                  </div>
                  <button on:click={() => hear(candidate)}>{words.alone}</button>
                  <button on:click={() => addToCorpus(candidate)}>{words.toCorpus}</button>
                </li>
              {/each}
            </ol>
            <p role="status">{corpusNotice} <button class="link" on:click={() => navigate("corpus")}>{words.openCorpus}</button></p>
          {:else}
            <p class="aside">{words.noMelody}</p>
          {/if}
        </section>

        <details bind:open={showEvents}>
          <summary>{words.events(selected.score.events.length)}</summary>
          {#if showEvents}
            <div class="table">
              <table>
                <thead><tr>{#each words.columns as column}<th>{column}</th>{/each}</tr></thead>
                <tbody>
                  {#each selected.score.events as event (event.id)}
                    <tr>
                      <td>{event.time.toFixed(2)}</td>
                      <td style={`color: ${COLORS[event.kind]}`}>{words.kinds[event.kind](1)}</td>
                      <td>{event.duration.toFixed(2)}</td>
                      <td>{event.notes.join(" ")}</td>
                      <td>{event.velocity.toFixed(2)}</td>
                      <td>{instrumentName(event.instrument)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {/if}
        </details>
      </article>
    {/if}
  </div>
  <DropZone open={toHear.length === 0} onFiles={takeFiles} />
</section>

<Recordings bind:songs={toHear} onKeep={addSong} />
