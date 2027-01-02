<script lang="ts">
  import { onDestroy } from "svelte";
  import { writeMidi } from "../../compose/files/midi";
  import { writeWav } from "../../compose/files/wav";
  import type { Piece } from "../../compose/piece";
  import type { Pulse } from "../../hearing/beat";
  import { vocalColour, VOCAL_RATE, VOICE_SECONDS } from "../../hearing/vocal";
  import type { Sung } from "../../hearing/write";
  import { vocalEvents, vocalScore } from "../../hearing/vocalScore";
  import { locale } from "../../ui/i18n";
  import Choir from "../compose/Choir.svelte";
  import { tr } from "../compose/interpret";
  import { provideNotes } from "../compose/notes";
  import { keepPiece } from "../compose/pieces";
  import { download } from "../storage";
  import { segment } from "./exportMp3";
  import type { Tape } from "./tape";
  import type { Answer, Task } from "./vocal.worker";
  import VocalWorker from "./vocal.worker?worker&inline";
  import wasmUrl from "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";

  export let source: Blob | Tape;
  export let from: number;
  export let to: number;
  export let name: string;
  export let youtubeUrl: string | undefined;
  export let pulse: Pulse;
  export let pause: () => void;
  export let listen: (buffer: AudioBuffer, mix: boolean) => void;
  export let preview: "solo" | "mix" | null;
  export let backing: boolean;
  export let vocals: Sung[];
  provideNotes();

  let job: Worker | null = null;
  let attempt = 0;
  let audio: AudioBuffer | null = null;
  let piece: Piece | null = null;
  let editing = false;
  let status = "";
  let progress = 0;
  let error = "";
  let saved = false;
  let enhanced = false;
  let consent = false;
  let dirty = false;
  let include = false;
  $: events = piece ? vocalEvents(piece, from) : [];
  $: count = events.length;
  $: vocals = include ? events : [];

  function cancel() {
    attempt++;
    job?.terminate();
    job = null;
    status = "";
  }
  onDestroy(cancel);

  async function input(action: Task["action"]) {
    if (action === "some") return [audio!.getChannelData(0).slice()];
    const { rate, channels } = await segment(source, from, to);
    if (rate === VOCAL_RATE) return channels;
    const offline = new OfflineAudioContext(1, Math.round((channels[0].length * VOCAL_RATE) / rate), VOCAL_RATE);
    const clip = offline.createBuffer(1, channels[0].length, rate);
    clip.getChannelData(0).set(channels[0]);
    const player = offline.createBufferSource();
    player.buffer = clip;
    player.connect(offline.destination);
    player.start();
    return [(await offline.startRendering()).getChannelData(0)];
  }

  async function start(action: Task["action"]) {
    if (job || (action === "some" && (!consent || !audio))) return;
    pause();
    error = "";
    progress = 0;
    status = tr("Préparation du son…", "Preparing audio…");
    const current = ++attempt;
    const failed = (reason: unknown) => {
      if (current !== attempt) return;
      console.error(reason);
      cancel();
      error = tr(
        "Le traitement a échoué. Vérifie la connexion et la mémoire disponible, ou essaie un extrait plus court.",
        "Processing failed. Check the connection and available memory, or try a shorter clip."
      );
    };
    try {
      const worker = new VocalWorker();
      job = worker;
      const channels = await input(action);
      if (job !== worker) return;
      worker.onmessageerror = worker.onerror = failed;
      worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (job !== worker) return;
        if (data.phase === "error") return failed(data.reason);
        if (data.phase !== "done") {
          progress = Math.round(data.progress * 100);
          status =
            data.phase === "download"
              ? tr("Chargement du modèle", "Loading model")
              : action === "some"
                ? tr("Transcription du chant", "Transcribing vocals")
                : tr("Séparation de la voix", "Separating vocals");
          return;
        }
        cancel();
        if (action !== "some") {
          audio = new AudioBuffer({ length: data.samples.length, sampleRate: VOCAL_RATE, numberOfChannels: 1 });
          audio.copyToChannel(data.samples, 0);
        }
        if (data.notes.length) {
          piece = vocalScore(name, data.notes, pulse, locale, vocalColour(data.samples));
          enhanced = action === "some";
          saved = dirty = false;
        } else {
          error = tr(
            "Aucune note chantée détectée. Essaie un passage avec une voix plus présente.",
            "No sung notes detected. Try a passage with clearer vocals."
          );
        }
      };
      const task: Task = { action, channels, wasm: new URL(wasmUrl, document.baseURI).href };
      worker.postMessage(
        task,
        channels.map((c) => c.buffer)
      );
    } catch (e) {
      failed(e);
    }
  }

  function save(p: Piece) {
    piece = { ...p, name: name.slice(0, 80), updatedAt: Date.now() };
    editing = false;
    dirty = true;
    saved = keepPiece(piece);
    error = saved
      ? ""
      : tr(
          "Stockage plein. Télécharge le MIDI vocal avant de fermer.",
          "Storage full. Download the vocal MIDI before closing."
        );
  }

  function edit() {
    pause();
    editing = true;
  }
</script>

<details class="vocals" data-testid="vocal-panel">
  <summary>
    {tr("Voix chantée", "Singing voice")}
    <small>{tr("Isoler · transcrire · diriger", "Isolate · transcribe · conduct")}</small>
  </summary>
  {#if to - from > VOICE_SECONDS}
    <p>
      {tr(
        "Resserre les bords de la bande pour sélectionner jusqu’à deux minutes.",
        "Trim the strip to select up to two minutes."
      )}
    </p>
  {:else if job}
    <div class="actions" role="status">
      <span>{status} {progress > 0 ? progress + " %" : ""}</span>
      <progress max="100" value={progress || undefined}></progress>
      <button on:click={cancel} data-testid="vocal-cancel">{tr("Annuler", "Cancel")}</button>
    </div>
  {:else if !audio}
    <p>
      {tr(
        "Pour un mixage, Demucs sépare le chant des instruments sur cet appareil. Pour une voix seule, passe directement aux notes, sans téléchargement.",
        "For a mix, Demucs separates singing from instruments on this device. For solo vocals, go straight to the notes without a download."
      )}
    </p>
    <div class="actions">
      <button on:click={() => start("separate")} data-testid="vocal-separate">
        {tr("Isoler la voix", "Isolate vocals")} · Demucs · 193 {tr("Mo", "MB")}
      </button>
      <button on:click={() => start("solo")} data-testid="vocal-transcribe">
        {tr("Ma piste est déjà vocale", "My track is already vocals")}
      </button>
    </div>
    <small>
      <a href={`${import.meta.env.BASE_URL}licenses/vocals.txt`} target="_blank" rel="noreferrer">
        Demucs Web · ONNX Runtime
      </a>
    </small>
  {:else}
    <div class="actions">
      <button aria-pressed={preview === "solo"} data-testid="vocal-solo" on:click={() => listen(audio!, false)}>
        {preview === "solo" ? "Ⅱ" : "▶"}
        {tr("Voix seule", "Voice only")}
      </button>
      <button
        aria-pressed={preview === "mix"}
        disabled={!backing}
        data-testid="vocal-mix"
        on:click={() => listen(audio!, true)}
      >
        {preview === "mix" ? "Ⅱ" : "▶"}
        {tr("Voix + accompagnement MIDI", "Voice + MIDI backing")}
      </button>
      <button
        data-testid="vocal-wav"
        on:click={() =>
          download(
            name + ".wav",
            new Blob([writeWav([audio!.getChannelData(0)], VOCAL_RATE)], { type: "audio/wav" })
          )}
      >
        {tr("Voix WAV", "Vocal WAV")}
      </button>
    </div>
    {#if !backing}<p>
        {tr("Active les accords ou la basse pour accompagner la voix.", "Enable chords or bass for backing.")}
      </p>{/if}
    {#if piece}
      <div class="actions">
        <span>{count} notes · {piece.tempo} BPM · {enhanced ? "SOME" : "YIN"}</span>
        <button class="main" on:click={edit} data-testid="vocal-edit">
          {tr("Éditer dans Voix et chœur", "Edit in Voices & choir")}
        </button>
        <button
          disabled={!count}
          data-testid="vocal-midi"
          on:click={() => download(name + ".mid", new Blob([writeMidi(piece!, youtubeUrl)], { type: "audio/midi" }))}
        >
          {tr("MIDI vocal", "Vocal MIDI")}
        </button>
      </div>
      {#if count}
        <label>
          <input type="checkbox" bind:checked={include} data-testid="vocal-include" />
          {tr(
            "Remplacer la mélodie par le chant et les paroles dans le MIDI complet",
            "Replace the melody with vocals and lyrics in the full MIDI"
          )}
        </label>
      {/if}
      <p>
        {saved
          ? tr("Partition enregistrée dans Composer.", "Score saved in Composer.")
          : tr(
              "La partition commence sur « la ». Saisis les paroles dans l’atelier, puis applique pour garder la partition dans Composer.",
              "The score starts on “la”. Enter lyrics in the workshop and apply to save the score in Composer."
            )}
      </p>
    {/if}
    {#if !enhanced && !dirty}
      <details class="advanced">
        <summary>{tr("Affiner la transcription avec SOME", "Refine transcription with SOME")}</summary>
        <p>
          <a href="https://github.com/openvpi/SOME" target="_blank" rel="noreferrer">OpenVPI</a> ·
          <a href="https://huggingface.co/kickvn/some-onnx" target="_blank" rel="noreferrer">
            ONNX · CC BY-NC-SA 4.0
          </a>
        </p>
        <label>
          <input type="checkbox" bind:checked={consent} />
          {tr(
            "Usage non commercial uniquement. Je souhaite charger ce modèle.",
            "Non-commercial use only. I want to load this model."
          )}
        </label>
        <button disabled={!consent} data-testid="vocal-some" on:click={() => start("some")}>
          SOME · 472 {tr("Mo", "MB")}
        </button>
      </details>
    {/if}
    <p>
      {tr("Modifier les bords de la bande réinitialise cette analyse.", "Trimming the clip resets this analysis.")}
    </p>
    <button
      class="link"
      on:click={() => {
        pause();
        audio = null;
        piece = null;
        error = "";
        include = enhanced = saved = dirty = consent = false;
      }}
    >
      {tr("Recommencer l’analyse vocale", "Restart vocal analysis")}
    </button>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</details>

{#if editing && piece}
  <Choir
    {piece}
    passage={Math.max(
      0,
      piece.tide.findIndex((b) => b.choir?.lines.some((l) => l.notes.length))
    )}
    apply={save}
    close={() => (editing = false)}
  />
{/if}

<style>
  .vocals {
    padding: 12px 16px;
    border: 1px solid var(--line);
    border-radius: 18px;
    background: #101937;
  }
  summary {
    cursor: pointer;
    color: var(--ember);
    font-weight: 600;
  }
  small {
    color: var(--ink-soft);
    font-weight: 400;
    margin-left: 8px;
  }
  p,
  .actions,
  .advanced {
    margin: 10px 0;
  }
  p,
  label {
    font-size: 15px;
    color: var(--ink-soft);
    line-height: 1.45;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .actions button[aria-pressed="true"] {
    background: #99dfda;
    color: #08102b;
  }
  .advanced label {
    display: block;
    margin-bottom: 10px;
  }
  a {
    color: var(--ember);
  }
  [role="alert"] {
    color: #ffb395;
  }
  progress {
    max-width: 100%;
    accent-color: #99dfda;
  }
</style>
