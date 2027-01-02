<script lang="ts">
  import { available, type Technique } from "../../compose/expression";
  import { CHOICES, VOICE_IDS, type VoiceId } from "../../compose/voices";
  import { recordingOf } from "../../compose/sound/instruments";
  import { takeVoice } from "../sound/capture";
  import { techniques } from "../compose/interpret";
  import { words } from "../compose/words";
  import { onDestroy, onMount, tick } from "svelte";
  import { locale } from "../../ui/i18n";
  import {
    categories,
    kinds,
    layer,
    MAX_BYTES,
    presets,
    readRecipe,
    schema,
    vary,
    type Recipe
  } from "../../sound/recipe";
  import { render, wav } from "../../sound/render";
  import { library, type Entry } from "../sound/library";
  import { sf2, sfz } from "../sound/banks";
  import { Player } from "../sound/player";
  import Fader from "../sound/Fader.svelte";
  import "../kit.css";
  import "../sound/workshop.css";

  const fr = locale === "fr";
  const tr = (a: string, b: string) => (fr ? a : b);
  const labels = fr
    ? {
        instrument: "Instrument",
        impact: "Impact",
        nature: "Nature",
        machine: "Machine",
        signal: "Signal",
        texture: "Texture",
        bar: "Lame",
        string: "Corde",
        sine: "Sinus",
        triangle: "Triangle",
        noise: "Bruit",
        sample: "Échantillon"
      }
    : {
        instrument: "Instrument",
        impact: "Impact",
        nature: "Nature",
        machine: "Machine",
        signal: "Signal",
        texture: "Texture",
        bar: "Bar",
        string: "String",
        sine: "Sine",
        triangle: "Triangle",
        noise: "Noise",
        sample: "Sample"
      };
  const factory = presets(fr);
  const player = new Player();
  const keys = "awsedftgyhujk";
  let recipe = structuredClone(factory[0]);
  let original = JSON.stringify(recipe);
  let selected = 0;
  let mine: Entry[] = [];
  let current = "preset-0";
  let query = "";
  let category = "";
  let status = "";
  let level = 0.65;
  let speed = 1;
  let playing = false;
  let audioFile: HTMLInputElement;
  let jsonFile: HTMLInputElement;
  let data = render(recipe);
  let drawing = wave(data);
  let timer: ReturnType<typeof setTimeout>;
  let dirtyAudio = false;
  let busy = false;

  let source: VoiceId | null = null;
  let technique: Technique = "auto";
  let drum = 36;
  let version = 0;
  const kitNames = [
    tr("Grave", "Low"),
    tr("Caisse claire", "Snare"),
    tr("Charleston", "Hi-hat"),
    tr("Bois", "Wood"),
    tr("Cymbale", "Cymbal")
  ];
  $: catalogue = VOICE_IDS.filter(
    (voice) =>
      (!category || category === (CHOICES.drums.includes(voice) ? "impact" : "instrument")) &&
      words.tide.voices[voice].toLowerCase().includes(query.trim().toLowerCase())
  );
  async function loadVoice(voice: VoiceId, next: Technique = "auto", hit = 36, append = false) {
    if (busy || (!append && !discard())) return;
    const request = ++version;
    busy = true;
    status = tr("Préparation du son…", "Preparing sound…");
    try {
      const kit = CHOICES.drums.includes(voice);
      const midi = kit ? hit : CHOICES.bass.includes(voice) && !CHOICES.melody.includes(voice) ? 36 : 60;
      const take = await takeVoice(voice, next, midi);
      if (request !== version) return;
      if (kit) take.name += " · " + kitNames[[36, 38, 42, 76, 49].indexOf(hit)];
      stop();
      if (append) {
        selected = recipe.layers.length;
        recipe = {
          ...recipe,
          seconds: Math.max(recipe.seconds, take.seconds),
          layers: [...recipe.layers, take.layers[0]]
        };
      } else {
        recipe = take;
        selected = 0;
        current = "preset-voice-" + voice;
        original = JSON.stringify(recipe);
        speed = 1;
        source = voice;
        technique = next;
        drum = hit;
      }
      await tick();
      play();
    } catch {
      status = tr(
        "Instrument indisponible. Réessaie avec une connexion.",
        "Instrument unavailable. Check your connection and retry."
      );
    } finally {
      busy = false;
    }
  }
  $: changed = original !== JSON.stringify(recipe);
  $: all = [...mine, ...factory.map((r, i) => ({ id: "preset-" + i, recipe: r }))];
  $: filtered = all.filter(
    (item) =>
      (!category || item.recipe.category === category) &&
      item.recipe.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  $: player.control(level, speed);
  $: schedule(recipe);

  onMount(asyncLoad);
  function asyncLoad() {
    void library()
      .then((items) => (mine = items))
      .catch(storageError);
  }
  onDestroy(() => {
    clearTimeout(timer);
    version++;
    player.dispose();
  });
  function storageError() {
    status = tr("Stockage local indisponible. Exporte le fichier JSON.", "Storage unavailable. Export the JSON file.");
  }

  function wave(samples: Float32Array) {
    const points: string[] = [];
    for (let x = 0; x < 240; x++) {
      let peak = 0;
      for (let i = Math.floor((x * samples.length) / 240); i < ((x + 1) * samples.length) / 240; i++)
        peak = Math.max(peak, Math.abs(samples[i]));
      const y = Math.max(0.7, Math.min(48, peak * 82));
      points.push("M" + (2 + 4 * x) + " " + (50 - y) + "v" + 2 * y);
    }
    return points.join("");
  }

  function schedule(value: Recipe) {
    status = "";
    dirtyAudio = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      refresh(value);
      if (playing && value.mode === "loop") play();
    }, 95);
  }
  function refresh(value: Recipe) {
    clearTimeout(timer);
    data = render(value);
    drawing = wave(data);
    dirtyAudio = false;
  }
  function play(note = 60) {
    if (dirtyAudio) refresh(recipe);
    try {
      player.play(recipe, data, note, level, speed, () => (playing = false));
      playing = true;
    } catch {
      status = tr("Lecture indisponible.", "Playback unavailable.");
    }
  }
  function stop() {
    player.stop();
    playing = false;
  }
  function release(note: number) {
    if (recipe.mode === "instrument") player.stop(note);
  }
  function key(event: KeyboardEvent, down: boolean) {
    if (
      recipe.mode !== "instrument" ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.repeat
    )
      return;
    const index = keys.indexOf(event.key.toLowerCase());
    if (index >= 0) down ? play(60 + index) : release(60 + index);
  }
  function discard() {
    return !changed || confirm(tr("Abandonner les modifications en cours ?", "Discard unsaved changes?"));
  }
  function blank() {
    choose(
      { ...factory[0], name: tr("Nouveau son", "New sound"), seconds: 1, layers: [layer("sine")], echo: 0 },
      "",
      true
    );
  }
  function choose(value: Recipe, id = "", imported = false) {
    if (!discard()) return;
    stop();
    selected = 0;
    source = null;
    recipe = structuredClone(value);
    original = imported ? "" : JSON.stringify(recipe);
    current = id;
    speed = 1;
    status = "";
  }
  async function save(copy: boolean) {
    const valid = schema.safeParse(recipe);
    if (!valid.success) {
      status = tr("Vérifie le nom et les réglages.", "Check the name and settings.");
      return;
    }
    busy = true;
    try {
      if (copy) {
        valid.data.name = valid.data.name.slice(0, 70) + tr(" (copie)", " (copy)");
      }
      recipe = structuredClone(valid.data);
      const id =
        copy || !current || current.startsWith("preset-")
          ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")
          : current;
      mine = await library({ id, recipe: valid.data });
      current = id;
      original = JSON.stringify(valid.data);
      query = category = "";
      status = tr("Enregistré sur cet appareil.", "Saved on this device.");
    } catch {
      storageError();
    } finally {
      busy = false;
    }
  }
  async function remove() {
    if (!confirm(tr("Supprimer cette création et ses modifications ?", "Delete this sound and its edits?"))) return;
    busy = true;
    try {
      mine = await library(current);
      stop();
      source = null;
      recipe = structuredClone(factory[0]);
      selected = 0;
      original = JSON.stringify(recipe);
      current = "preset-0";
      status = "";
    } catch {
      storageError();
    } finally {
      busy = false;
    }
  }
  async function read(input: HTMLInputElement, sample: boolean) {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    busy = true;
    try {
      if (sample) {
        const decoded = await player.sample(file);
        stop();
        selected = recipe.layers.length;
        recipe.layers = [...recipe.layers, { ...layer("sample", 261.63, 0.8, 0), pcm: decoded.pcm }];
        recipe.seconds = decoded.seconds;
        status = file.name;
      } else {
        if (file.size > MAX_BYTES) throw new Error();
        choose(readRecipe(await file.text()), "", true);
      }
    } catch {
      status = sample
        ? tr("Audio illisible ou trop long (5 s maximum).", "Unreadable audio or longer than 5 s.")
        : tr("Recette invalide ou trop volumineuse.", "Invalid or oversized recipe.");
    } finally {
      busy = false;
    }
  }
  async function send(action: "json" | "wav" | "share" | "sf2" | "sfz") {
    const parsed = schema.safeParse(recipe);
    if (!parsed.success) {
      status = tr("Vérifie le nom et les réglages.", "Check the name and settings.");
      return;
    }
    if (dirtyAudio) refresh(recipe);
    const snapshot = parsed.data;
    const suffix = { wav: ".wav", json: ".museeka.json", share: ".museeka.json", sf2: ".sf2", sfz: ".sfz.zip" };
    let file: File;
    try {
      const blob =
        action === "sf2"
          ? await sf2(snapshot, data)
          : action === "sfz"
            ? await sfz(snapshot, data)
            : action === "wav"
              ? wav(data)
              : new Blob([JSON.stringify(snapshot)], { type: "application/json" });
      file = new File([blob], snapshot.name + suffix[action], { type: blob.type });
    } catch {
      status = tr("Export impossible.", "Export failed.");
      return;
    }
    if (action === "share" && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if ((e as Error).name !== "AbortError") status = tr("Partage indisponible.", "Sharing unavailable.");
      }
      return;
    }
    const a = document.createElement("a");
    a.download = file.name;
    a.href = URL.createObjectURL(file);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    if (action === "share")
      status = tr(
        "Envoie le fichier téléchargé pour partager le son.",
        "Send the downloaded file to share this sound."
      );
  }
</script>

<svelte:window on:keydown={(e) => key(e, true)} on:keyup={(e) => key(e, false)} on:blur={stop} />
<section class="kit workshop">
  <header>
    <h1>{tr("Atelier sonore", "Sound workshop")}</h1>
    <div class="actions">
      <button disabled={busy} on:click={blank}>+ {tr("Nouveau", "New")}</button>
      <input hidden type="file" accept=".json" bind:this={jsonFile} on:change={() => read(jsonFile, false)} />
      <button disabled={busy} on:click={() => jsonFile.click()}>{tr("Importer", "Import")} JSON</button>
      <button on:click={() => send("share")}>{tr("Partager", "Share")} ↗</button>
      <button class="main" disabled={busy} on:click={() => save(false)}>
        {tr("Enregistrer", "Save")}{changed ? " •" : ""}
      </button>
    </div>
  </header>
  <div aria-live="polite" class="feedback">{status}</div>
  <div class="layout">
    <aside>
      <h2>{tr("Bibliothèque", "Library")}</h2>
      <input
        type="search"
        bind:value={query}
        placeholder={tr("Rechercher un son", "Search sounds")}
        aria-label={tr("Recherche", "Search")}
      />
      <select bind:value={category} aria-label={tr("Filtrer", "Filter")}>
        <option value="">{tr("Toutes les catégories", "All categories")}</option>
        {#each categories as c}<option value={c}>{labels[c]}</option>{/each}
      </select>
      <div class="collection">
        {#each filtered as item (item.id)}
          <button class:active={current === item.id} disabled={busy} on:click={() => choose(item.recipe, item.id)}>
            <span>{item.recipe.name}</span><small>
              {labels[item.recipe.category]}{item.id.startsWith("preset-") ? "" : " · " + tr("Moi", "Mine")}
            </small>
          </button>
        {/each}
        {#each catalogue as voice}
          <button
            disabled={busy}
            class:active={source === voice}
            data-testid={"catalog-" + voice}
            on:click={() => loadVoice(voice)}
          >
            <span>{words.tide.voices[voice]}</span>
            <small>
              {CHOICES.drums.includes(voice)
                ? tr("Kit de percussions", "Drum kit")
                : recordingOf(voice)
                  ? tr("Instrument enregistré", "Recorded instrument")
                  : tr("Instrument synthétisé", "Synthesized instrument")}
            </small>
          </button>
        {/each}
        {#if !filtered.length && !catalogue.length}<small>{tr("Aucun son trouvé", "No matches")}</small>{/if}
      </div>
    </aside>
    <article>
      <div class="identity">
        <input aria-label={tr("Nom du son", "Sound name")} maxlength="80" bind:value={recipe.name} />
        <select aria-label={tr("Catégorie", "Category")} bind:value={recipe.category}>
          {#each categories as c}<option value={c}>{labels[c]}</option>{/each}
        </select>
        <select aria-label={tr("Jeu", "Mode")} bind:value={recipe.mode} on:change={stop}>
          <option value="instrument">{tr("Clavier", "Keyboard")}</option>
          <option value="shot">{tr("Ponctuel", "One shot")}</option>
          <option value="loop">{tr("Boucle", "Loop")}</option>
        </select>
      </div>
      {#if source}
        {@const voice = source}
        <div class="source-controls">
          <label>
            {tr("Mode de jeu", "Playing technique")}
            <select
              disabled={busy}
              data-testid="catalog-technique"
              value={technique}
              on:change={async (e) => {
                const el = e.currentTarget;
                await loadVoice(voice, el.value as Technique, drum);
                el.value = technique;
              }}
            >
              {#each available(voice).filter((t) => !["normal", "slide", "legato", "breath"].includes(t)) as t}
                <option value={t}>{t === "auto" ? tr("Ordinaire", "Ordinary") : techniques[t]}</option>
              {/each}
            </select>
          </label>
          {#if CHOICES.drums.includes(voice)}
            <label>
              {tr("Percussion", "Drum")}
              <select
                disabled={busy}
                data-testid="drum"
                value={drum}
                on:change={async (e) => {
                  const el = e.currentTarget;
                  await loadVoice(voice, technique, +el.value);
                  el.value = String(drum);
                }}
              >
                {#each [36, 38, 42, 76, 49] as n, i}<option value={n}>{kitNames[i]}</option>{/each}
              </select>
            </label>
          {/if}
          <small>
            {tr(
              "Prise modifiable. Changer le jeu remplace la prise.",
              "Editable take. Changing technique replaces the take."
            )}
          </small>
        </div>
      {/if}
      <div class="scope">
        <svg viewBox="0 0 960 100" preserveAspectRatio="none" aria-label={tr("Forme d’onde", "Waveform")} role="img">
          <path d={drawing} fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" />
        </svg>
        <div class="transport">
          <button class="main" on:click={() => (playing ? stop() : play())}>
            {playing ? tr("■ Arrêter", "■ Stop") : tr("▶ Écouter", "▶ Play")}
          </button>
          <Fader title={tr("Intensité", "Level")} bind:value={level} />
          <Fader title={tr("Vitesse", "Speed")} min={0.25} max={3} unit="×" bind:value={speed} />
        </div>
      </div>
      {#if recipe.mode === "instrument"}
        <div class="keyboard">
          {#each keys.split("") as letter, i}
            <button
              class:black={[1, 3, 6, 8, 10].includes(i)}
              aria-label={"MIDI " + (60 + i)}
              on:pointerdown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                play(60 + i);
              }}
              on:lostpointercapture={() => release(60 + i)}
              on:click={(e) => {
                if (!e.detail) play(60 + i);
              }}
            >
              {letter.toUpperCase()}
            </button>
          {/each}
        </div>
      {/if}
      <div class="source-controls">
        <select
          aria-label={tr("Ajouter un instrument", "Layer an instrument")}
          disabled={busy || recipe.layers.length >= 4}
          on:change={(e) => {
            if (e.currentTarget.value) void loadVoice(e.currentTarget.value as VoiceId, "auto", 36, true);
            e.currentTarget.value = "";
          }}
        >
          <option value="">{tr("+ Ajouter un instrument", "+ Layer an instrument")}</option>
          {#each VOICE_IDS as voice}<option value={voice}>{words.tide.voices[voice]}</option>{/each}
        </select>
        <small>
          {tr("Prises adaptées de", "Recordings adapted from")}
          <a href="https://github.com/Makefully-Studios/tonejs-instruments" target="_blank" rel="noreferrer">
            tonejs-instruments
          </a>
          · <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>
        </small>
      </div>
      <div class="layers">
        <div class="actions">
          {#each recipe.layers as l, i}
            <button class:active={selected === i} on:click={() => (selected = i)}>{i + 1} · {labels[l.kind]}</button>
          {/each}
          <button
            disabled={busy || recipe.layers.length === 4}
            on:click={() => {
              selected = recipe.layers.length;
              recipe.layers = [...recipe.layers, layer("sine")];
            }}
          >
            + {tr("Couche", "Layer")}
          </button>
          <input hidden type="file" accept="audio/*" bind:this={audioFile} on:change={() => read(audioFile, true)} />
          <button disabled={busy || recipe.layers.length === 4} title="5 s max" on:click={() => audioFile.click()}>
            + Audio
          </button>
        </div>
        {#each recipe.layers as l, i}
          {#if selected === i}
            <div class="controls">
              {#if l.kind !== "sample"}
                <select aria-label={tr("Source", "Source")} bind:value={l.kind}>
                  {#each kinds.slice(0, -1) as kind}<option value={kind}>{labels[kind]}</option>{/each}
                </select>
              {:else}<span>{labels.sample} · {(l.pcm!.length / 192000).toFixed(2)} s</span>{/if}
              <Fader title={tr("Hauteur", "Pitch")} min={20} max={4000} step={0.01} unit="Hz" bind:value={l.hz} />
              <Fader title="Volume" bind:value={l.gain} />
              <Fader title={tr("Attaque", "Attack")} max={2} step={0.001} unit="s" bind:value={l.attack} />
              <Fader title={tr("Déclin", "Decay")} max={8} unit="s" bind:value={l.decay} />
              {#if ["bar", "string", "noise"].includes(l.kind)}<Fader
                  title={tr("Couleur", "Color")}
                  bind:value={l.color}
                />{/if}
            </div>
            <button
              class="link"
              disabled={recipe.layers.length === 1}
              on:click={() => {
                recipe.layers = recipe.layers.filter((_, j) => j !== i);
                selected = 0;
              }}
            >
              {tr("Retirer la couche", "Remove layer")}
            </button>
          {/if}
        {/each}
      </div>
      <h2>{tr("Mixage", "Mix")}</h2>
      <div class="controls mix">
        <Fader title={tr("Durée", "Duration")} min={0.1} max={5} step={0.01} unit="s" bind:value={recipe.seconds} />
        <Fader title={tr("Filtre", "Filter")} min={80} max={20000} step={10} unit="Hz" bind:value={recipe.cutoff} />
        <Fader title={tr("Écho", "Echo")} bind:value={recipe.echo} />
        <Fader title="Variation" bind:value={recipe.variation} />
      </div>
      <div class="actions">
        <button
          on:click={() => {
            recipe = vary(recipe);
            status = "";
          }}
        >
          {tr("Créer une variante", "Make variation")}
        </button>
        {#if current && !current.startsWith("preset-")}
          <button disabled={busy} on:click={() => save(true)}>{tr("Dupliquer", "Duplicate")}</button>
          <button disabled={busy} on:click={remove}>{tr("Supprimer", "Delete")}</button>
        {/if}
        <button on:click={() => send("json")}>↓ Osage JSON</button>
        <button on:click={() => send("wav")}>↓ WAV</button>
        <button on:click={() => send("sf2")}>↓ SF2</button>
        <button on:click={() => send("sfz")}>↓ SFZ</button>
      </div>
      <details>
        <summary>{tr("Comment utiliser ce son ?", "How do I use this sound?")}</summary>
        <p>
          {tr(
            "Enregistre le son, puis choisis-le dans la liste des instruments de la marée du compositeur. Le morceau garde sa propre copie.",
            "Save the sound, then pick it from the instrument list in the composer’s Tide view. The piece keeps its own copy."
          )}
        </p>
        <p>
          {tr(
            "Pour Osage, exporte le JSON et associe-le à un émetteur. Intensité et vitesse simulent les commandes de l’expérience. Une variation ajoute de petites différences de hauteur à chaque frappe.",
            "For Osage, export JSON and bind it to an emitter. Level and speed preview live controls. Variation changes pitch slightly between strikes."
          )}
        </p>
        <p>
          {tr(
            "Ajoute jusqu’à quatre couches. Déclin à zéro maintient le son. Un échantillon de cinq secondes au plus est intégré au fichier. Vérifie tes droits avant de le partager.",
            "Add up to four layers. Zero decay sustains the sound. Samples of up to five seconds are embedded. Check your rights before sharing."
          )}
        </p>
      </details>
      <small>
        {tr(
          "Le fichier Osage garde les réglages et les échantillons. Le WAV contient une prise à vitesse normale.",
          "Osage files keep settings and samples. WAV contains a single take at normal speed."
        )}
      </small>
    </article>
  </div>
</section>
