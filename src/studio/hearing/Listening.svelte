<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { Recording } from "../../audio/Recording";
  import type { InstrumentId } from "../../core/types";
  import { usualLook } from "../../generation/stones";
  import { LOWEST, type Heard } from "../../hearing/heard";
  import { pickNotes, type HeardNote } from "../../hearing/notes";
  import { phrased } from "../../hearing/phrasing";
  import type { Understood } from "../../hearing/understood";
  import { voicesOf, type Voice } from "../../hearing/voices";
  import { writeHeard, type Sung } from "../../hearing/write";
  import { extractMelodyCandidates } from "../../melody/extraction/extractor";
  import { GM_PROGRAMS, parseMidiArrayBuffer } from "../../music/midi";
  import { midiToNoteName } from "../../music/notes";
  import { youtubeLink } from "../../music/youtube";
  import { t } from "../../ui/i18n";
  import { instrumentIds, instrumentName } from "../../ui/names";
  import { formatTime, noteLabel } from "../../ui/tracks";
  import { createListener } from "../instruments/listen";
  import { loadLooks } from "../instruments/looks";
  import "../kit.css";
  import { download, makeMidiId, type StoredMidi } from "../storage";
  import { bufferOf, HEAVIEST, listenTo, LONGEST, makeSense, soundOf, together, trackOf, type Work } from "./ear";
  import { encode, segment } from "./exportMp3";
  import "./hearing.css";
  import { readLink } from "./link";
  import Mp3Worker from "./mp3.worker?worker&inline";
  import { glowOf, HIGHEST, paintGlow, paintMoments, paintReading, paintRing, paintShade, paintStars, paintWave, prepared, starAt, starFrom, TURN, type Star, type View } from "./sky";
  import { Tape } from "./tape";
  import Vocals from "./Vocals.svelte";
  import { words } from "./words";

  /** A file, or a tape that is still being recorded. */
  export let song: File | Tape;
  export let onKeep: (midi: StoredMidi) => void;
  export let onClose: () => void;

  type Phase = "opening" | "hearing" | "heard" | "failed";
  const MODES = ["original", "both", "notes"] as const;
  const VOICES: Voice[] = ["melody", "chords", "bass"];
  const EDGES = ["from", "to"] as const;
  type Edge = (typeof EDGES)[number];
  const PLAYERS = instrumentIds.filter((id) => id !== "woodblock");
  const LICENSE = `${import.meta.env.BASE_URL}licenses/basic-pitch.txt`;

  /** Pixels in a second of music, and how many seconds are in sight at most. */
  const PACE = 90;
  const MOST_SECONDS = 14;
  /** Seconds in sight of a tape that is being recorded, at least: its sound is heard a few seconds later. */
  const LEAST_SECONDS = 9;
  /** Where the music is read in the view, from its left edge, and where it ends. */
  const READ_AT = 0.35;
  const ENDS_AT = 0.96;
  const WAITING = "#8f9fff";
  /** Likelihood a note needs, from the most detail to the least. */
  const [ALL, FEW] = [0.3, 0.9];
  const needed = (detail: number) => FEW + (ALL - FEW) * detail;
  /** Seconds after which a note is missed, rather than played late: nobody follows the music while the page is out of sight. */
  const MISSED = 0.2;
  /** Seconds after which a tape that hears nothing says so, and those its whole line shows at first. */
  const HOPE = 8;
  const SECOND_THOUGHTS = 6;
  const FIRST_LINE = 60;
  /** The shortest song that can be cut out, and how far an edge goes with one key. In seconds. */
  const SHORTEST = 1;
  const NUDGE = 0.1;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const live = song instanceof Tape;
  let title = song instanceof File ? song.name.replace(/\.[^.]+$/, "").replace(/_/g, " ") : "";
  const listener = createListener();
  const looks = loadLooks();
  const colorOf = (instrument: InstrumentId) => (looks[instrument] ?? usualLook(instrument)).color;

  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let sky: HTMLCanvasElement;
  let strip: HTMLCanvasElement;
  /** Its width changes when a phone is turned, and a phone held flat only has room for it once all is heard. */
  let stripWidth = 0;
  let phase: Phase = "opening";
  let notice = "";
  let closed = false;

  let source: Blob | Tape | null = song instanceof Tape ? song : null;
  let originalMp3 = false;
  let encoder: Worker | null = null;
  let encoding = false;
  let mp3Error = false;
  let link = song instanceof Tape ? song.youtubeUrl ?? "" : "";
  $: youtubeUrl = link.trim() ? youtubeLink(readLink(link) ?? "") : undefined;
  $: invalidSource = Boolean(link.trim() && !youtubeUrl);

  let listening: Work<unknown> | null = null;
  let recording: Recording | null = null;
  /** What is listened to, until all of it is heard. */
  let tape: Tape | null = null;
  /** Nothing more comes in: what is left of it is being heard. And whether the visitor decided so. */
  let over = false;
  let stopped = false;
  let glows: HTMLCanvasElement[] = [];
  /** How far the sound is seen turning into notes. */
  let reading = 0;
  let share = 0;
  let duration = 0;
  let heard: Heard | null = null;
  let understood: Understood | null = null;
  /** The part of it that is the song: an advertisement or some applause may be around. */
  let kept: Record<Edge, number> = { from: 0, to: 0 };
  let pulling: { edge: Edge; shift: number } | null = null;
  let settling: ReturnType<typeof setTimeout> | undefined;
  /** Whoever closes a tape loses it, so they are asked twice. */
  let leaving = false;

  let detail = 0.65;
  let players: Record<Voice, InstrumentId> = { melody: "violin", chords: "piano", bass: "cello" };
  let resting: Partial<Record<Voice, boolean>> = {};
  /** Notes the visitor added or removed, by name. */
  let decided: Record<string, boolean> = {};

  let mode: (typeof MODES)[number] = "both";
  let vocals: Sung[] = [];
  let vocal: Recording | null = null;
  let preview: "solo" | "mix" | null = null;
  let time = 0;
  let playing = false;
  let playRequest = 0;
  /** How many times instruments are being waited for. */
  let loading = 0;
  let frame = 0;
  const opening = performance.now();
  let before = opening;
  let view: View = { from: 0, seconds: MOST_SECONDS, low: LOWEST, high: HIGHEST };
  let shine = { glow: 1, stars: 0 };
  let press: { x: number; y: number; time: number; moving: boolean } | null = null;
  /** The note reached with the keyboard, by name, and what is said of it. */
  let inHand = "";
  let said = "";
  let withKeys = false;

  const nameOf = ({ start, midi }: Pick<HeardNote, "start" | "midi">) => `${start.toFixed(3)} ${midi}`;

  const inSong = (moment: number, { from, to }: typeof kept) => moment >= from && moment < to;

  $: possible = (understood?.notes ?? []).filter(({ start }) => inSong(start, kept)).map((note) => (nameOf(note) in decided ? { ...note, sure: decided[nameOf(note)] ? 1 : 0 } : note));
  $: heardNotes = pickNotes(possible, needed(detail));
  $: voices = voicesOf(heardNotes);
  $: notes = phrased(heardNotes, voices, players);
  $: counts = VOICES.map((voice) => ({ voice, count: voices.filter((other) => other === voice).length })).filter(({ count }) => count > 0);
  $: played = notes.flatMap((note, index) => (resting[voices[index]] ? [] : [{ ...note, voice: voices[index], instrument: players[voices[index]] }]));
  $: chosen = new Set(notes.map(nameOf));
  $: stars = [
    ...possible.filter((note) => !chosen.has(nameOf(note))).map(({ start, end, midi }): Star => ({ start, end, midi, color: WAITING, strength: 0, faint: true })),
    ...notes.map(({ start, end, midi, velocity }, index): Star => ({ start, end, midi, color: colorOf(players[voices[index]]), strength: velocity, faint: Boolean(resting[voices[index]]) }))
  ];
  $: pitches = phase === "heard" && notes.length > 0 ? notes.map(({ midi }) => midi) : [LOWEST + 2, HIGHEST - 2];
  $: range = { low: pitches.reduce((a, b) => Math.min(a, b)) - 2, high: pitches.reduce((a, b) => Math.max(a, b)) + 2 };
  $: bars = understood ? understood.pulse.beats.filter((beat, index) => (index - understood!.pulse.first) % understood!.pulse.bar === 0 && inSong(beat, kept)) : [];
  $: tempo = understood ? (understood.pulse.steady ? words.steady(Math.round(60 / (understood.pulse.beats[1] - understood.pulse.beats[0]))) : words.free) : "";
  $: status = phase === "opening" ? words.opening : phase === "hearing" ? (over ? words.ending : duration > 0 ? words.hearing : words.waiting) : phase === "heard" ? `${words.heard(notes.length)}, ${tempo}` : "";
  $: progress = phase !== "hearing" || duration === 0 ? "" : live ? words.lasting(formatTime(duration)) : words.percent(Math.floor(share * 100));
  $: waiting = loading > 0 && !playing;
  /** How much the window of the video hides, as long as it plays. */
  $: hidden = song instanceof Tape && (phase === "opening" || phase === "hearing") ? song.hidden : 0;
  $: recording?.setVolume(preview || mode === "notes" ? 0 : mode === "both" ? 0.6 : 1);
  $: listener.hush(!playing || (preview ? preview === "solo" : mode === "original"));
  $: if (stripWidth > 0 && phase === "heard") paintStrip(stars, range, kept);

  onMount(() => {
    show();
    void listen();
    frame = requestAnimationFrame(draw);
  });

  function show() {
    dialog.showModal();
    heading.focus();
  }

  onDestroy(() => {
    closed = true;
    cancelAnimationFrame(frame);
    clearTimeout(settling);
    encoder?.terminate();
    listening?.dismiss();
    tape?.end();
    vocal?.dispose();
    recording?.dispose();
    listener.dispose();
  });

  // ─── Hearing ───────────────────────────────────────────────────────────

  async function listen() {
    const file = song instanceof File ? song : null;
    const buffer = file && (await opened(file));
    if (closed || phase === "failed") return;
    if (song instanceof Tape) tape = song;
    else {
      tape = new Tape(together(buffer!));
      tape.end();
      duration = buffer!.duration;
    }
    phase = "hearing";
    let turns = 0;
    try {
      const work = listenTo(tape, (turn, { held }) => {
        glows[turn] = glowOf(held);
        turns++;
        share = Math.min(1, (turns * TURN) / duration);
        paintStrip([], range);
      });
      listening = work;
      ({ heard, understood } = await work.done);
    } catch (caught) {
      console.error(caught);
      tape.end();
      return fail(words.failed(file?.name));
    } finally {
      if (live) duration = tape.seconds;
      kept = { from: 0, to: duration };
    }
    const surest = understood.notes.reduce((most, { sure }) => Math.max(most, sure), 0);
    if (surest < ALL && (duration < SHORTEST || !tape.sound.some(x => Math.abs(x) > 0.002))) return fail(words.silent(file?.name));
    const isFull = live && tape.seconds >= LONGEST;
    const isUnsure = surest < needed(detail);
    if (isUnsure) detail = 1;
    notice = [isFull ? words.full(LONGEST / 60) : "", surest < ALL ? words.silent(file?.name) : isUnsure ? words.unsure : "", tape.hidden > 0 && (isFull || stopped) ? words.stillPlays : ""].filter(Boolean).join(" ");
    recording = new Recording(buffer ?? bufferOf(tape));
    tape = null;
    phase = "heard";
    void listener.load(Object.values(players)).catch(console.error); // said again if it still fails when playing
    await tick();
    if (!dialog?.contains(document.activeElement)) heading?.focus(); // the button that ended it is gone
  }

  /** Reads a file, or says why it cannot be heard. */
  async function opened(file: File): Promise<AudioBuffer | null> {
    const isTooLong = (seconds = 0) => Math.floor(seconds) > LONGEST;
    try {
      const track = await trackOf(file);
      if (track && !isTooLong(track.seconds)) {
        source = await track.sound();
        originalMp3 = Boolean(track.mp3);
      }
      const buffer = source instanceof Blob ? await soundOf(source) : null;
      if (buffer && !isTooLong(buffer.duration)) return buffer;
      fail(track ? words.tooLong(file.name, LONGEST / 60) : words.tooHeavy(file.name, HEAVIEST));
    } catch {
      fail(words.unreadable(file.name));
    }
    return null;
  }

  function fail(reason: string) {
    notice = reason;
    phase = "failed";
  }

  /** Nothing may be playing, or not the page that is shared. */
  function despair(now: number) {
    if (duration === 0 && now - opening > 1000 * HOPE) notice = words.nothingComes;
    else if (duration > 0 && notice === words.nothingComes) notice = "";
  }

  function finish() {
    if (over) return;
    over = stopped = true;
    leaving = false;
    notice = "";
    tape?.end();
  }

  function leave() {
    if (!live || duration === 0 || phase === "failed" || leaving) return onClose();
    leaving = true;
    notice = words.leaving;
    setTimeout(() => {
      leaving = false;
      if (notice === words.leaving) notice = "";
    }, 1000 * SECOND_THOUGHTS);
  }

  // ─── Cutting ───────────────────────────────────────────────────────────

  /** Moves an edge of the song, and shows what is there. */
  function pull(edge: Edge, to: number) {
    pause();
    letGo();
    kept = { ...kept, [edge]: edge === "from" ? Math.max(0, Math.min(kept.to - SHORTEST, to)) : Math.min(duration, Math.max(kept.from + SHORTEST, to)) };
    time = kept[edge];
  }

  /** Once the edges rest, makes sense of what is left: what was cut no longer counts for the beat. */
  function settle(after = 0) {
    clearTimeout(settling);
    settling = setTimeout(async () => {
      listening?.dismiss();
      const work = makeSense(heard!, kept.from, kept.to);
      listening = work;
      try {
        understood = await work.done;
      } catch (caught) {
        console.error(caught); // the notes are still there, and so is their beat
      }
    }, after);
  }

  function grab(event: PointerEvent & { currentTarget: HTMLElement }, edge: Edge) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pulling = { edge, shift: event.clientX - placeOf(kept[edge]) };
  }

  const placeOf = (moment: number) => strip.getBoundingClientRect().left + (moment / duration) * strip.clientWidth;

  function drag(event: PointerEvent) {
    if (!pulling) return;
    pull(pulling.edge, ((event.clientX - pulling.shift - strip.getBoundingClientRect().left) / strip.clientWidth) * duration);
  }

  function release() {
    if (pulling) settle();
    pulling = null;
  }

  function nudge(event: KeyboardEvent, edge: Edge) {
    const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -Infinity, End: Infinity }[event.key];
    if (!way) return;
    event.preventDefault();
    pull(edge, kept[edge] + way * NUDGE);
    settle(500);
  }

  // ─── Drawing ───────────────────────────────────────────────────────────

  function draw(now: number) {
    if (phase === "failed") return;
    frame = requestAnimationFrame(draw);
    const seconds = Math.min(0.1, (now - before) / 1000);
    before = now;
    if (playing) follow();
    const { context, size } = prepared(sky);
    const recorded = live && phase === "hearing";
    if (recorded) {
      duration = tape?.seconds ?? 0;
      over = tape?.ended ?? false;
      despair(now);
    }
    const inSight = Math.min(MOST_SECONDS, Math.max(recorded ? LEAST_SECONDS : 0, size.width / PACE));
    const heardUntil = glows.length * TURN;
    // At the pace of the music, or faster when it is late.
    reading = Math.min(heardUntil, reading + seconds * Math.max(1, 1 + 4 * (heardUntil - reading - TURN)));
    // The sound of a video comes out of the window that plays it.
    const endsAt = hidden > 0 ? Math.max(0.5, Math.min(ENDS_AT, ((innerWidth + size.width) / 2 - hidden) / size.width)) : ENDS_AT;
    const wanted = phase === "heard" ? time - READ_AT * inSight : recorded ? duration - endsAt * inSight : reading - 0.7 * inSight;
    const ease = (from: number, to: number) => (reducedMotion ? to : from + (to - from) * (1 - Math.exp(-7 * seconds)));
    view = {
      seconds: inSight,
      from: ease(view.from, Math.max(0, Math.min(wanted, duration - endsAt * inSight))),
      low: ease(view.low, range.low),
      high: ease(view.high, range.high)
    };
    shine = { glow: ease(shine.glow, phase === "heard" ? 0.3 : 1), stars: ease(shine.stars, phase === "heard" ? 1 : 0) };
    paintGlow(context, size, view, glows, shine.glow, phase === "heard" ? Infinity : reading);
    if (phase !== "heard") {
      if (!tape) return;
      paintWave(context, size, view, tape.sound, reading);
      if (duration > 0) paintReading(context, size, view, reading);
      return;
    }
    paintMoments(context, size, view, bars, "rgba(255, 246, 230, 0.09)");
    paintStars(context, size, view, stars, playing ? time : -1, shine.stars);
    paintShade(context, size, view, kept);
    paintMoments(context, size, view, [time], "#fff6e6");
    const held = inHand && stars.find((star) => nameOf(star) === inHand);
    if (held) paintRing(context, size, view, held);
  }

  /** The whole song on one line. */
  function paintStrip(stars: Star[], range: Pick<View, "low" | "high">, song?: typeof kept) {
    const { context, size } = prepared(strip);
    const whole = { from: 0, seconds: song ? duration : Math.max(duration, live ? FIRST_LINE : 0), ...range };
    paintGlow(context, size, whole, glows, song ? 0.35 : 1);
    if (tape) paintWave(context, size, whole, tape.sound, glows.length * TURN);
    paintStars(context, size, whole, stars.filter(({ faint }) => !faint), -1, 1);
    if (song) paintShade(context, size, whole, song);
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
  $: backing = played.filter(n => n.voice !== "melody");
  const audible = () => preview === "mix" ? backing
    : preview === "solo" || mode === "original" ? [] : played;
  const heardNow = () => [...new Set(audible().map(({ instrument }) => instrument))];

  async function listenToVoice(buffer: AudioBuffer, mix: boolean) {
    const next = mix ? "mix" : "solo";
    const stop = preview === next;
    pause();
    if (stop) return;
    preview = next;
    vocal = new Recording(buffer);
    time = kept.from;
    await play();
  }

  async function play() {
    letGo();
    const request = ++playRequest;
    if (!recording || playing) return;
    const ready = await gather(heardNow());
    if (request !== playRequest) return;
    if (!ready) return pause();
    if (time >= kept.to - 0.1) time = kept.from;
    playing = true;
    recording.play(time);
    vocal?.play(time - kept.from);
  }

  function changeMode(choice: typeof mode) {
    if (preview) pause();
    mode = choice;
    if (playing) void gather(heardNow());
  }

  function pause() {
    playRequest++;
    playing = false;
    recording?.pause();
    vocal?.dispose();
    vocal = null;
    preview = null;
  }

  /** Sounds the notes reached since the last time. */
  function follow() {
    if (!recording) return;
    const last = time;
    time = recording.time;
    if (preview || mode !== "original") {
      for (const { start, end, midi, velocity, instrument } of audible()) {
        if (start < last || start >= time || time - start > MISSED) continue;
        listener.sound({ generator: "note", instrument, baseNote: midiToNoteName(midi), duration: end - start, velocity }, time - start);
      }
    }
    if (time >= kept.to) pause();
  }

  /** Follows the hand along the strip, or one key after another, without leaving the song. */
  function slide({ currentTarget }: { currentTarget: HTMLInputElement }) {
    seek(Number(currentTarget.value));
    currentTarget.value = String(time);
  }

  function seek(to: number) {
    letGo();
    time = Math.max(kept.from, Math.min(kept.to, to));
    if (playing) {
      recording?.play(time);
      vocal?.play(time - kept.from);
    }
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

  const tell = ({ start, midi, faint }: Star) => (said = words.note(`${noteLabel(midiToNoteName(midi))!.name} ${Math.floor(midi / 12) - 1}`, formatTime(start - kept.from), !faint));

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
    const included = vocals.length ? backing : played;
    const instruments = [...new Set(included.map(({ instrument }) => instrument))];
    const band = instruments.map((instrument) => {
      const sung = [...new Set(included.filter(n => n.instrument === instrument).map(n => n.voice))];
      return { name: sung.length === 1 ? words.voices[sung[0]] : instrumentName(instrument), program: GM_PROGRAMS[instrument], voices: sung };
    });
    return writeHeard(nameIt(), included, included.map(({ voice }) => voice), understood!.pulse, band, youtubeUrl, vocals);
  }

  const nameIt = () => title.trim() || words.untitled;

  function keep() {
    const id = makeMidiId();
    const score = parseMidiArrayBuffer(written().buffer, nameIt());
    onKeep({ id, fileName: `${nameIt()}.mid`, importedAt: Date.now(), score, melodyCandidates: extractMelodyCandidates(score, id) });
  }

  const take = () => download(`${nameIt()}.mid`, new Blob([written()], { type: "audio/midi" }));

  async function takeMp3() {
    if (!source || encoding) return;
    const name = `${nameIt()}.mp3`;
    const { from, to } = kept;
    mp3Error = false;
    encoding = true;
    try {
      if (originalMp3 && source instanceof Blob && from === 0 && to === duration) {
        return download(name, source);
      }
      const input = await segment(source, from, to);
      if (closed) return;
      encoder = new Mp3Worker();
      const mp3 = await encode(encoder, input);
      if (!closed) download(name, mp3);
    } catch {
      mp3Error = true;
    } finally {
      encoder?.terminate();
      encoder = null;
      encoding = false;
    }
  }

  /** Keys are for this song, not for the page underneath. */
  function onKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if ((event.target as HTMLElement).closest("dialog") !== dialog) return;
    if (event.key !== " " || (event.target as HTMLElement).closest("button:not(.edge), select, input:not([type=range]), summary, a")) return;
    event.preventDefault();
    if (playing) pause();
    else void play();
  }
</script>

<svelte:window on:pagehide={pause} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog class="kit hearing" style={`--hidden: ${hidden}px`} bind:this={dialog} aria-labelledby="hearing-title" data-phase={phase} data-testid="hearing" on:cancel|preventDefault={leave} on:close={() => closed || show()} on:keydown={onKeydown}>
  <header>
    <div>
      <h1 id="hearing-title" tabindex="-1" bind:this={heading}>
        {#if phase === "failed"}{title || words.untitled}{:else}<input bind:value={title} placeholder={words.nameIt} aria-label={words.name} maxlength="120" autocomplete="off" data-testid="hearing-name" />{/if}
      </h1>
      <p aria-live="polite" data-testid="hearing-status">{status}<span aria-hidden="true">{progress}</span></p>
    </div>
    <button class="round" on:click={leave} aria-label={words.close} data-testid="hearing-close">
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
  <div class="strip" hidden={phase === "failed"} bind:clientWidth={stripWidth}>
    <canvas bind:this={strip} aria-hidden="true"></canvas>
    {#if phase === "heard"}
      <span style={`left: ${(view.from / duration) * 100}%; width: ${Math.min(1, view.seconds / duration) * 100}%`} aria-hidden="true"></span>
      <input type="range" min="0" max={duration} step="0.05" value={time} aria-label={words.place} aria-valuetext={formatTime(time - kept.from)} on:input={slide} data-testid="hearing-seek" />
      {#each EDGES as edge (edge)}
        <button
          class="edge {edge}"
          role="slider"
          style={`left: ${(kept[edge] / duration) * 100}%`}
          aria-label={words.edges[edge]}
          aria-valuemin="0"
          aria-valuemax={duration}
          aria-valuenow={kept[edge]}
          aria-valuetext={formatTime(kept[edge])}
          on:pointerdown={(event) => grab(event, edge)}
          on:pointermove={drag}
          on:pointerup={release}
          on:pointercancel={release}
          on:keydown={(event) => nudge(event, edge)}
          data-testid={`hearing-${edge}`}
        ></button>
      {/each}
    {/if}
  </div>

  {#if phase === "opening" || phase === "hearing"}
    <div class="player">
      {#if live}<button class="main" on:click={finish} aria-disabled={over} data-testid="hearing-end">{words.end}</button>{/if}
      <p class="aside">{live ? words.untilSilence : ""} {words.alone}</p>
    </div>
  {:else if phase === "heard"}
    <div class="player">
      <button class="round solid" on:click={playing ? pause : play} aria-label={playing ? t("pause") : t("play")} aria-busy={waiting} data-testid="hearing-play">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" : "M8 4.8v14.4L19.5 12Z"} /></svg>
      </button>
      <time>{waiting ? words.loading : `${formatTime(time - kept.from)} / ${formatTime(kept.to - kept.from)}`}</time>
      <div class="segments" role="radiogroup" aria-label={words.listenTo}>
        {#each MODES as choice}
          <label><input class="visually-hidden" type="radio" name="hearing-mode" value={choice} checked={!preview && mode === choice} on:change={() => changeMode(choice)} />{words.modes[choice]}</label>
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
  {/if}

  {#if phase === "heard" && source && understood}
    {#key kept}
      <Vocals bind:vocals {source} from={kept.from} to={kept.to} name={`${title.trim() || words.untitled} · ${words.vocal}`}
        {youtubeUrl} pulse={understood.pulse} {pause} listen={listenToVoice} {preview} backing={backing.length > 0} />
    {/key}
  {/if}

  {#if phase === "heard" || (phase === "failed" && kept.to > 0)}
    <footer>
      {#if phase === "heard"}
        <label class="source">
          {words.source}
          <input type="url" bind:value={link} aria-invalid={invalidSource} placeholder="https://youtu.be/…" maxlength="2048" data-testid="hearing-youtube" />
          {#if invalidSource}<span role="alert">{words.invalidSource}</span>{/if}
        </label>
        <button class="main" on:click={keep} disabled={(!played.length && !vocals.length) || invalidSource || encoding} data-testid="hearing-keep">{words.keep}</button>
        <button on:click={take} disabled={(!played.length && !vocals.length) || invalidSource} data-testid="hearing-download">{words.download}</button>
      {/if}
      <button on:click={takeMp3} disabled={encoding} aria-live="polite" data-testid="hearing-mp3">{encoding ? words.encoding : words.mp3}</button>
      {#if mp3Error}<p class="notice" role="alert">{words.mp3Error}</p>{/if}
      <p class="aside">{words.honest} {words.thanks} <a href={LICENSE} target="_blank" rel="noopener">Basic Pitch</a> (Spotify). MP3 · <a href="https://lame.sourceforge.io/" target="_blank" rel="noopener noreferrer">LAME</a> / <a href="https://github.com/shijinyu/lamejs" target="_blank" rel="noopener noreferrer">lamejs</a> (LGPL).</p>
    </footer>
  {/if}
</dialog>
