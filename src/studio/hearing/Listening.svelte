<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { Recording } from "../../audio/Recording";
  import type { InstrumentId } from "../../core/types";
  import { usualLook } from "../../generation/stones";
  import { LOWEST } from "../../hearing/heard";
  import type { Understood } from "../../hearing/listen";
  import { pickNotes, type HeardNote } from "../../hearing/notes";
  import { voicesOf, type Voice } from "../../hearing/voices";
  import { writeHeard } from "../../hearing/write";
  import { extractMelodyCandidates } from "../../melody/extraction/extractor";
  import { GM_PROGRAMS, parseMidiArrayBuffer } from "../../music/midi";
  import { midiToNoteName } from "../../music/notes";
  import { t } from "../../ui/i18n";
  import { instrumentIds, instrumentName } from "../../ui/names";
  import { formatTime, noteLabel } from "../../ui/tracks";
  import { createListener } from "../instruments/listen";
  import { loadLooks } from "../instruments/looks";
  import "../kit.css";
  import { download, makeMidiId, type StoredMidi } from "../storage";
  import { lengthOf, listenTo, LONGEST, soundOf, together, type Listening } from "./ear";
  import "./hearing.css";
  import { glowOf, HIGHEST, paintGlow, paintMoments, paintRing, paintStars, prepared, starAt, starFrom, TURN, type Star, type View } from "./sky";
  import { words } from "./words";

  export let file: File;
  export let onKeep: (midi: StoredMidi) => void;
  export let onClose: () => void;

  type Phase = "opening" | "hearing" | "heard" | "failed";
  const MODES = ["original", "both", "notes"] as const;
  const VOICES: Voice[] = ["melody", "chords", "bass"];
  const PLAYERS = instrumentIds.filter((id) => id !== "woodblock");
  const LICENSE = `${import.meta.env.BASE_URL}licenses/basic-pitch.txt`;

  /** Pixels in a second of music, and how many seconds are in sight at most. */
  const PACE = 90;
  const MOST_SECONDS = 14;
  /** Where the music is read in the view, from its left edge. */
  const READ_AT = 0.35;
  const WAITING = "#8f9fff";
  /** Likelihood a note needs, from the most detail to the least. */
  const [ALL, FEW] = [0.3, 0.9];
  const needed = (detail: number) => FEW + (ALL - FEW) * detail;
  /** Seconds after which a note is missed, rather than played late: nobody follows the music while the page is out of sight. */
  const MISSED = 0.2;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const title = file.name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  const listener = createListener();
  const looks = loadLooks();
  const colorOf = (instrument: InstrumentId) => (looks[instrument] ?? usualLook(instrument)).color;

  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let sky: HTMLCanvasElement;
  let strip: HTMLCanvasElement;
  let phase: Phase = "opening";
  let notice = "";
  let closed = false;

  let listening: Listening | null = null;
  let recording: Recording | null = null;
  let glows: HTMLCanvasElement[] = [];
  let share = 0;
  let duration = 0;
  let understood: Understood | null = null;

  let detail = 0.65;
  let players: Record<Voice, InstrumentId> = { melody: "violin", chords: "piano", bass: "cello" };
  let resting: Partial<Record<Voice, boolean>> = {};
  /** Notes the visitor added or removed, by name. */
  let decided: Record<string, boolean> = {};

  let mode: (typeof MODES)[number] = "both";
  let time = 0;
  let playing = false;
  /** How many times instruments are being waited for. */
  let loading = 0;
  let frame = 0;
  let before = performance.now();
  let view: View = { from: 0, seconds: MOST_SECONDS, low: LOWEST, high: HIGHEST };
  let shine = { glow: 1, stars: 0 };
  let press: { x: number; y: number; time: number; moving: boolean } | null = null;
  /** The note reached with the keyboard, by name, and what is said of it. */
  let inHand = "";
  let said = "";
  let withKeys = false;

  const nameOf = ({ start, midi }: Pick<HeardNote, "start" | "midi">) => `${start.toFixed(3)} ${midi}`;

  $: possible = (understood?.notes ?? []).map((note) => (nameOf(note) in decided ? { ...note, sure: decided[nameOf(note)] ? 1 : 0 } : note));
  $: notes = pickNotes(possible, needed(detail));
  $: voices = voicesOf(notes);
  $: counts = VOICES.map((voice) => ({ voice, count: voices.filter((other) => other === voice).length })).filter(({ count }) => count > 0);
  $: played = notes.flatMap((note, index) => (resting[voices[index]] ? [] : [{ ...note, voice: voices[index], instrument: players[voices[index]] }]));
  $: chosen = new Set(notes.map(nameOf));
  $: stars = [
    ...possible.filter((note) => !chosen.has(nameOf(note)) && (note.sure > ALL / 2 || nameOf(note) in decided)).map(({ start, end, midi }): Star => ({ start, end, midi, color: WAITING, strength: 0, faint: true })),
    ...notes.map(({ start, end, midi, velocity }, index): Star => ({ start, end, midi, color: colorOf(players[voices[index]]), strength: velocity, faint: Boolean(resting[voices[index]]) }))
  ];
  $: pitches = phase === "heard" && notes.length > 0 ? notes.map(({ midi }) => midi) : [LOWEST + 2, HIGHEST - 2];
  $: range = { low: pitches.reduce((a, b) => Math.min(a, b)) - 2, high: pitches.reduce((a, b) => Math.max(a, b)) + 2 };
  $: bars = understood ? understood.pulse.beats.filter((_, index) => (index - understood!.pulse.first) % understood!.pulse.bar === 0) : [];
  $: tempo = understood ? (understood.pulse.steady ? words.steady(Math.round(60 / (understood.pulse.beats[1] - understood.pulse.beats[0]))) : words.free) : "";
  $: status = phase === "opening" ? words.opening : phase === "hearing" ? words.hearing : phase === "heard" ? `${words.heard(notes.length)}, ${tempo}` : "";
  $: waiting = loading > 0 && !playing;
  $: recording?.setVolume(mode === "notes" ? 0 : mode === "both" ? 0.6 : 1);
  $: listener.hush(!playing || mode === "original");
  $: if (strip && phase === "heard") paintStrip(stars, range);

  onMount(() => {
    dialog.showModal();
    heading.focus();
    void listen();
    frame = requestAnimationFrame(draw);
  });

  onDestroy(() => {
    closed = true;
    cancelAnimationFrame(frame);
    listening?.dismiss();
    recording?.dispose();
    listener.dispose();
  });

  // ─── Hearing ───────────────────────────────────────────────────────────

  async function listen() {
    const isTooLong = (seconds = 0) => Math.floor(seconds) > LONGEST;
    let buffer: AudioBuffer;
    try {
      if (isTooLong(await lengthOf(file))) return fail(words.tooLong(file.name, LONGEST / 60));
      buffer = await soundOf(file);
    } catch {
      return fail(words.unreadable(file.name));
    }
    if (closed) return;
    if (isTooLong(buffer.duration)) return fail(words.tooLong(file.name, LONGEST / 60));
    duration = buffer.duration;
    phase = "hearing";
    let turns = 0;
    try {
      listening = listenTo(together(buffer), (turn, { held }) => {
        glows[turn] = glowOf(held);
        turns++;
        share = Math.min(1, (turns * TURN) / duration);
        paintStrip([], range);
      });
      understood = await listening.done;
    } catch (caught) {
      console.error(caught);
      return fail(words.failed(file.name));
    }
    const surest = understood.notes.reduce((most, { sure }) => Math.max(most, sure), 0);
    if (surest < ALL) return fail(words.silent(file.name));
    if (surest < needed(detail)) {
      detail = 1;
      notice = words.unsure;
    }
    recording = new Recording(buffer);
    phase = "heard";
    void listener.load(Object.values(players)).catch(console.error); // said again if it still fails when playing
  }

  function fail(reason: string) {
    notice = reason;
    phase = "failed";
  }

  // ─── Drawing ───────────────────────────────────────────────────────────

  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const seconds = Math.min(0.1, (now - before) / 1000);
    before = now;
    if (playing) follow();
    const { context, size } = prepared(sky);
    const inSight = Math.min(MOST_SECONDS, size.width / PACE);
    const heardUntil = glows.length * TURN;
    const wanted = phase === "heard" ? time - READ_AT * inSight : heardUntil - 0.9 * inSight;
    const ease = (from: number, to: number) => (reducedMotion ? to : from + (to - from) * (1 - Math.exp(-7 * seconds)));
    view = {
      seconds: inSight,
      from: ease(view.from, Math.max(0, Math.min(wanted, Math.max(duration, heardUntil) - inSight))),
      low: ease(view.low, range.low),
      high: ease(view.high, range.high)
    };
    shine = { glow: ease(shine.glow, phase === "heard" ? 0.3 : 1), stars: ease(shine.stars, phase === "heard" ? 1 : 0) };
    paintGlow(context, size, view, glows, shine.glow);
    if (phase !== "heard") return;
    paintMoments(context, size, view, bars, "rgba(255, 246, 230, 0.09)");
    paintStars(context, size, view, stars, playing ? time : -1, shine.stars);
    paintMoments(context, size, view, [time], "#fff6e6");
    const held = inHand && stars.find((star) => nameOf(star) === inHand);
    if (held) paintRing(context, size, view, held);
  }

  /** The whole song on one line. */
  function paintStrip(stars: Star[], range: Pick<View, "low" | "high">) {
    const { context, size } = prepared(strip);
    const whole = { from: 0, seconds: duration, ...range };
    paintGlow(context, size, whole, glows, stars.length > 0 ? 0.35 : 1);
    paintStars(context, size, whole, stars.filter(({ faint }) => !faint), -1, 1);
  }

  // ─── Listening to it ───────────────────────────────────────────────────

  /** Waits for the instruments that are about to be heard, and says so if they do not come. */
  async function gather(instruments: InstrumentId[]): Promise<boolean> {
    notice = "";
    loading++;
    try {
      await listener.prepare(instruments);
      return !closed;
    } catch (caught) {
      console.error(caught);
      notice = words.noSound;
      return false;
    } finally {
      loading--;
    }
  }

  /** The original needs no instrument. */
  const heardNow = () => (mode === "original" ? [] : [...new Set(played.map(({ instrument }) => instrument))]);

  async function play() {
    letGo();
    if (!recording || !(await gather(heardNow())) || playing) return;
    if (time >= duration - 0.1) time = 0;
    playing = true;
    recording.play(time);
  }

  function changeMode(choice: typeof mode) {
    mode = choice;
    if (playing) void gather(heardNow());
  }

  function pause() {
    playing = false;
    recording?.pause();
  }

  /** Sounds the notes reached since the last time. */
  function follow() {
    if (!recording) return;
    const last = time;
    time = recording.time;
    if (mode !== "original") {
      for (const { start, end, midi, velocity, instrument } of played) {
        if (start < last || start >= time || time - start > MISSED) continue;
        listener.sound({ generator: "note", instrument, baseNote: midiToNoteName(midi), duration: end - start, velocity }, time - start);
      }
    }
    if (time >= duration) pause();
  }

  function seek(to: number) {
    letGo();
    time = Math.max(0, Math.min(duration, to));
    if (playing) recording?.play(time);
  }

  function give(voice: Voice, instrument: InstrumentId) {
    players = { ...players, [voice]: instrument };
    void gather([instrument]);
  }

  // ─── The sky under a finger, or under the keys ─────────────────────────

  /** Takes a note out of the song, or puts it in. */
  const change = (star: Star) => (decided = { ...decided, [nameOf(star)]: star.faint });

  function pressDown(event: PointerEvent) {
    if (phase !== "heard" || !event.isPrimary || event.button !== 0) return;
    press = { x: event.clientX, y: event.clientY, time, moving: false };
    sky.setPointerCapture(event.pointerId);
  }

  function pressMove(event: PointerEvent) {
    if (!press) return;
    const along = event.clientX - press.x;
    press.moving ||= Math.abs(along) > 6;
    if (press.moving) seek(press.time - (along / sky.clientWidth) * view.seconds);
  }

  function pressUp(event: PointerEvent) {
    if (!press) return;
    const { moving } = press;
    press = null;
    if (moving) return;
    const { left, top } = sky.getBoundingClientRect();
    const star = starAt(stars, { width: sky.clientWidth, height: sky.clientHeight }, view, event.clientX - left, event.clientY - top);
    if (star) change(star);
  }

  function letGo() {
    inHand = "";
    said = "";
  }

  const tell = ({ start, midi, faint }: Star) => (said = words.note(`${noteLabel(midiToNoteName(midi))!.name} ${Math.floor(midi / 12) - 1}`, formatTime(start), !faint));

  /** From one note to another with the arrows: the music waits at each of them. */
  function walk(event: KeyboardEvent) {
    if (phase !== "heard" || event.altKey || event.ctrlKey || event.metaKey) return;
    const held = stars.find((star) => nameOf(star) === inHand);
    if (event.key === "Enter" && held) {
      change(held);
      tell({ ...held, faint: !held.faint });
    }
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    const next = starFrom(stars, held ?? { start: time, end: time, midi: -Infinity }, event.key);
    if (!next) return;
    if (playing) pause();
    seek(next.start);
    inHand = nameOf(next);
    tell(next);
  }

  function leaveSky() {
    letGo();
    withKeys = false;
  }

  // ─── Keeping it ────────────────────────────────────────────────────────

  function written(): Uint8Array<ArrayBuffer> {
    const instruments = [...new Set(played.map(({ instrument }) => instrument))];
    const band = instruments.map((instrument) => {
      const sung = counts.flatMap(({ voice }) => (players[voice] === instrument && !resting[voice] ? [voice] : []));
      return { name: sung.length === 1 ? words.voices[sung[0]] : instrumentName(instrument), program: GM_PROGRAMS[instrument], voices: sung };
    });
    return writeHeard(title, played, played.map(({ voice }) => voice), understood!.pulse, band);
  }

  function keep() {
    const id = makeMidiId();
    const score = parseMidiArrayBuffer(written().buffer, title);
    onKeep({ id, fileName: `${title}.mid`, importedAt: Date.now(), score, melodyCandidates: extractMelodyCandidates(score, id) });
  }

  const take = () => download(`${title}.mid`, new Blob([written()], { type: "audio/midi" }));

  /** Keys are for this song, not for the page underneath. */
  function onKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (event.key !== " " || (event.target as HTMLElement).closest("button, select, input:not([type=range]), a")) return;
    event.preventDefault();
    if (playing) pause();
    else void play();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog class="kit hearing" bind:this={dialog} aria-labelledby="hearing-title" data-phase={phase} data-testid="hearing" on:cancel|preventDefault={onClose} on:keydown={onKeydown}>
  <header>
    <div>
      <h1 id="hearing-title" tabindex="-1" bind:this={heading}>{title}</h1>
      <p aria-live="polite" data-testid="hearing-status">{status}{#if phase === "hearing"}<span aria-hidden="true">{words.percent(Math.floor(share * 100))}</span>{/if}</p>
    </div>
    <button class="round" on:click={onClose} aria-label={words.close} data-testid="hearing-close">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </header>

  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

  <canvas
    class="sky"
    bind:this={sky}
    role={phase === "heard" ? "application" : "img"}
    aria-label={phase === "heard" ? `${words.sky} ${words.keys}` : words.sky}
    tabindex={phase === "heard" ? 0 : undefined}
    hidden={phase === "failed"}
    data-testid="hearing-sky"
    on:pointerdown={pressDown}
    on:pointermove={pressMove}
    on:pointerup={pressUp}
    on:pointercancel={() => (press = null)}
    on:keydown={walk}
    on:focus={() => (withKeys = sky.matches(":focus-visible"))}
    on:blur={leaveSky}
  ></canvas>
  <p class="visually-hidden" aria-live="polite" data-testid="hearing-note">{waiting ? words.loading : said}</p>
  <div class="strip" hidden={phase === "failed"}>
    <canvas bind:this={strip} aria-hidden="true"></canvas>
    {#if phase === "heard"}
      <span style={`left: ${(view.from / duration) * 100}%; width: ${Math.min(1, view.seconds / duration) * 100}%`} aria-hidden="true"></span>
      <input type="range" min="0" max={duration} step="0.05" value={time} aria-label={words.place} aria-valuetext={formatTime(time)} on:input={(event) => seek(Number(event.currentTarget.value))} data-testid="hearing-seek" />
    {/if}
  </div>

  {#if phase === "opening" || phase === "hearing"}
    <p class="aside">{words.alone}</p>
  {:else if phase === "heard"}
    <div class="player">
      <button class="round solid" on:click={playing ? pause : play} aria-label={playing ? t("pause") : t("play")} aria-busy={waiting} data-testid="hearing-play">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
      </button>
      <time>{waiting ? words.loading : `${formatTime(time)} / ${formatTime(duration)}`}</time>
      <div class="segments" role="radiogroup" aria-label={words.listenTo}>
        {#each MODES as choice}
          <label><input class="visually-hidden" type="radio" name="hearing-mode" value={choice} checked={mode === choice} on:change={() => changeMode(choice)} />{words.modes[choice]}</label>
        {/each}
      </div>
      <p class="aside">{withKeys ? words.keys : words.touch}</p>
    </div>

    <div class="choices">
      <ul>
        {#each counts as { voice, count } (voice)}
          <li class:resting={resting[voice]} style={`--voice: ${colorOf(players[voice])}`}>
            <button class="round" on:click={() => (resting = { ...resting, [voice]: !resting[voice] })} aria-pressed={!resting[voice]} aria-label={words.sings(words.voices[voice])} data-testid={`hearing-${voice}`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" /><path class="line" d={resting[voice] ? "m16 9.5 5 5m0-5-5 5" : "M15.5 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8"} /></svg>
            </button>
            <span><strong>{words.voices[voice]}</strong><small>{words.count(count)}</small></span>
            <select value={players[voice]} on:change={(event) => give(voice, event.currentTarget.value as InstrumentId)} aria-label={words.playedBy(words.voices[voice])}>
              {#each PLAYERS as id}<option value={id}>{instrumentName(id)}</option>{/each}
            </select>
          </li>
        {/each}
      </ul>
      <label class="detail">
        {words.detail}
        <input type="range" min="0" max="1" step="0.05" bind:value={detail} aria-valuetext={`${Math.round(detail * 100)} %`} style={`--played: ${detail * 100}%`} data-testid="hearing-detail" />
        <span><small>{words.essential}</small><small>{words.everything}</small></span>
      </label>
    </div>

    <footer>
      <button class="main" on:click={keep} disabled={played.length === 0} data-testid="hearing-keep">{words.keep}</button>
      <button on:click={take} disabled={played.length === 0} data-testid="hearing-download">{words.download}</button>
      <p class="aside">{words.honest} {words.thanks} <a href={LICENSE} target="_blank" rel="noopener">Basic Pitch</a> (Spotify).</p>
    </footer>
  {/if}
</dialog>
