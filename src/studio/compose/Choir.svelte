<script lang="ts">
  import { onMount, tick } from "svelte";
  import { locale } from "../../ui/i18n";
  import { barOf, beatOf, unswung, stepSeconds } from "../../compose/rhythm";
  import { type Piece, FASTEST, SLOWEST } from "../../compose/piece";
  import {
    arrange,
    setText,
    entryAt,
    desks,
    ranges,
    type Entry,
    type Choir,
    type Line
  } from "../../compose/singing/score";
  import { ipa, syllables } from "../../compose/singing/lyrics";
  import { musicXML, readMusicXML } from "../../compose/singing/musicxml";
  import { Player } from "../../compose/sound/player";
  import { render } from "../../compose/sound/render";
  import { writeWav } from "../../compose/files/wav";
  import { takePhrase } from "../sound/capture";
  import { download, downloadJson } from "../storage";
  import { inPassage, noteDisplay } from "./notes";
  import { tr } from "./interpret";
  import { rehearsal } from "./choral";
  import NoteSwitch from "./NoteSwitch.svelte";
  import ChoirStaff from "./ChoirStaff.svelte";
  export let piece: Piece;
  export let passage: number;
  export let apply: (p: Piece) => void;
  export let close: () => void;
  const names = noteDisplay();
  const labels = locale === "fr" ? desks : ["Soprano", "Alto", "Tenor", "Bass"];
  const bar = barOf(piece.meter),
    beat = beatOf(piece.meter);
  const count = (i: number) => piece.sections[piece.tide[i].section].chords.length;
  const drafts = piece.tide.map((b) => (b.choir ? structuredClone(b.choir) : undefined));
  let score: Choir = drafts[passage] ?? arrange(piece, passage, locale);
  let original = JSON.stringify(score);
  let lyrics = score.lyrics;
  let pending = false;
  let sheet: HTMLDivElement;
  let dialog: HTMLDialogElement;
  let file: HTMLInputElement;
  const firstDesk = (choir: Choir) => Math.max(0, choir.lines.findIndex(l => l.on && l.notes.length));
  let desk = firstDesk(score),
    selected = 0,
    measure = 0,
    solo = -1,
    tempo = piece.tempo,
    now = -1;
  let backing = false,
    loopBar = false,
    playing = false,
    busy = false,
    oneLine = false;
  let status = "",
    lastTap = 0;
  let gesture = 1;
  function conduct(event: PointerEvent) {
    const pad = event.currentTarget as HTMLElement;
    if (event.type === "pointerdown") pad.setPointerCapture(event.pointerId);
    else if (!pad.hasPointerCapture(event.pointerId)) return;
    const r = pad.getBoundingClientRect();
    const limit = (x: number) => Math.max(0, Math.min(1, x));
    gesture = Math.round(100 * limit(1 - (event.clientY - r.top) / r.height)) / 100;
    tempo = Math.round(SLOWEST + (FASTEST - SLOWEST) * limit((event.clientX - r.left) / r.width));
  }
  const player = new Player(() => programme);
  const pitch = (n: Entry) => inPassage(piece, passage, n.at, n.midi) + (Math.floor(n.midi / 12) - 1);
  $: bars = count(passage);
  $: size = bar * bars;
  $: line = score.lines[desk];
  $: current = line.notes[selected];
  $: words = syllables(lyrics, score.language);
  $: mix = rehearsal(piece, passage, score, tempo, solo, backing, loopBar ? measure : -1, true);
  $: programme = { ...mix, deskLevels: mix.deskLevels?.map((v) => v * gesture) };
  $: if (playing && programme) void player.refresh().catch(fail);
  $: seconds = programme.performance.length * stepSeconds(piece.meter, tempo);
  $: sounding = score.lines.flatMap((l, d) =>
    (solo < 0 ? l.on : solo === d) ? l.notes.filter((n) => n.text && n.at <= now && now < n.at + n.length) : []
  );
  $: activeBar = now < 0 ? measure : Math.min(bars - 1, Math.floor(now / bar));
  onMount(() => {
    dialog.showModal();
    const timer = setInterval(() => {
      const step = player.position();
      if (step !== null) {
        now = unswung(piece.meter, piece.swing, step) + (loopBar ? measure * bar : 0);
        const cursor = sheet.querySelector(".baton");
        if (cursor && sheet.scrollWidth > sheet.clientWidth) {
          const left = cursor.getBoundingClientRect().left - sheet.getBoundingClientRect().left;
          if (left < 125 || left > sheet.clientWidth - 26) sheet.scrollLeft += left - 152;
        }
      }
    }, 40);
    return () => {
      clearInterval(timer);
      player.stop();
    };
  });
  function stop() {
    player.stop();
    playing = false;
    now = -1;
  }
  function fail() {
    stop();
    status = tr("Lecture indisponible.", "Playback unavailable.");
  }
  async function play() {
    if (playing) {
      stop();
      return;
    }
    if (pending) {
      setLyrics();
      await tick();
    }
    status = "";
    playing = true;
    void player.play(loopBar ? 0 : measure * bar).catch(fail);
  }
  // Restart on the same bar so that the two timbres can be compared on the same words.
  async function engine(value: "classic" | "neural") {
    if ((score.engine ?? "classic") === value) return;
    const restart = playing;
    if (restart) {
      measure = activeBar;
      stop();
    }
    score = { ...score, engine: value };
    if (restart) {
      await tick();
      await play();
    }
  }
  function selectBar(m: number) {
    measure = m;
    selected = score.lines[desk].notes.findIndex(
      (n) => n.at + n.length > measure * bar && n.at < (measure + 1) * bar
    );
    sheet.scrollLeft = 0;
    if (playing) player.seek(loopBar ? 0 : m * bar);
  }
  function choose(d: number, i?: number) {
    desk = d;
    measure = activeBar;
    selected =
      i ?? score.lines[d].notes.findIndex((n) => n.at + n.length > measure * bar && n.at < (measure + 1) * bar);
  }
  function updateLine(d: number, change: Partial<Line>) {
    score = { ...score, lines: score.lines.map((l, i) => (i === d ? { ...l, ...change } : l)) };
  }
  function changeNote(change: Partial<Entry>) {
    updateLine(desk, { notes: line.notes.map((n, i) => (i === selected ? { ...n, ...change } : n)) });
  }
  function insert(d: number, at: number) {
    const notes = [...score.lines[d].notes];
    const next = notes.find((n) => n.at > at);
    const midi = notes.filter((n) => n.at < at).at(-1)?.midi ?? next?.midi ?? [69, 62, 55, 48][d];
    const added = entryAt(at, Math.min(4, (next?.at ?? size) - at), midi);
    notes.push(added);
    notes.sort((a, b) => a.at - b.at);
    updateLine(d, { notes });
    choose(d, notes.indexOf(added));
  }
  function remove() {
    const notes = line.notes.filter((_, i) => i !== selected);
    updateLine(desk, { notes });
    selected = Math.min(selected, notes.length - 1);
  }
  function setLyrics() {
    score = setText(score, lyrics, score.language, oneLine ? desk : -1);
    pending = false;
    status = "";
  }
  function collect(force = false) {
    if (pending) setLyrics();
    if (force || JSON.stringify(score) !== original) drafts[passage] = score;
  }
  function switchPassage(index: number) {
    stop();
    collect();
    passage = index;
    score = drafts[index] ?? arrange(piece, index, locale);
    lyrics = score.lyrics;
    desk = firstDesk(score);
    selected = 0;
    measure = 0;
    solo = -1;
    status = "";
    pending = false;
    original = JSON.stringify(score);
  }
  function commit(clear = false) {
    if (clear) drafts[passage] = undefined;
    else collect(true);
    stop();
    apply({ ...piece, tempo, tide: piece.tide.map((b, i) => ({ ...b, choir: drafts[i] })) });
  }
  function tap() {
    const time = performance.now(),
      delta = time - lastTap;
    if (lastTap && delta < 1800 && delta > 260)
      tempo = Math.max(SLOWEST, Math.min(FASTEST, Math.round(60000 / delta)));
    lastTap = time;
  }
  async function load() {
    const f = file.files?.[0];
    if (!f) return;
    stop();
    busy = true;
    try {
      if (f.size > 1500000) throw Error();
      score = readMusicXML(await f.text(), score, piece.meter, bars);
      pending = false;
      lyrics = score.lyrics;
      desk = score.lines.findIndex((l) => l.on);
      selected = 0;
      measure = 0;
      solo = -1;
      status = tr("Partition chargée dans le brouillon.", "Score loaded into the draft.");
    } catch {
      status = tr(
        "Import impossible. Vérifie le format, les durées et la mesure.",
        "Import failed. Check format, durations and meter."
      );
    } finally {
      busy = false;
      file.value = "";
    }
  }
  async function exportAudio(osage: boolean) {
    if (pending) setLyrics();
    busy = true;
    status = "";
    stop();
    try {
      const take = rehearsal(
        piece,
        passage,
        { ...score, lines: score.lines.map((l) => ({ ...l, level: l.level * gesture })) },
        tempo,
        solo,
        backing,
        loopBar ? measure : -1,
        false
      );
      if (!take.performance.vocals?.length) throw Error();
      if (osage) downloadJson("choir.museeka.json", await takePhrase(take));
      else {
        const out = await render(take.piece, take.performance);
        const wav = writeWav([out.getChannelData(0), out.getChannelData(1)], out.sampleRate);
        download("choir.wav", new Blob([wav], { type: "audio/wav" }));
      }
    } catch {
      status = tr("Vérifie qu’un pupitre chante dans la sélection.", "Check a part is singing in the selection.");
    } finally {
      busy = false;
    }
  }
</script>

<dialog class="kit choir" bind:this={dialog} aria-labelledby="choir-title" on:cancel|preventDefault={close}>
  <header>
    <div class="title">
      <small>{piece.name} · {piece.meter}</small>
      <h1 id="choir-title">{tr("Voix et chœur", "Voices & choir")}</h1>
    </div>
    <button on:click={close}>{tr("Annuler", "Cancel")}</button>
    <button class="main" disabled={busy} data-testid="apply-choir" on:click={() => commit()}>
      {tr("Appliquer", "Apply")}
    </button>
  </header>
  <div class="engines row">
    <div class="choices" role="group" aria-label={tr("Moteur vocal", "Vocal engine")}>
      <button data-testid="voice-neural" aria-pressed={score.engine === "neural"} on:click={() => engine("neural")}>
        {tr("Voix neuronale", "Neural voice")}
      </button>
      <button data-testid="voice-classic" aria-pressed={score.engine !== "neural"} on:click={() => engine("classic")}>
        {tr("Classique", "Classic")}
      </button>
    </div>
    <small>
      {score.engine === "neural"
        ? tr("Timbre appris sur la parole française · Calcul local", "Trained on French speech · Runs locally")
        : tr("Synthèse par formants · Calcul local", "Formant synthesis · Runs locally")}
    </small>
  </div>
  <section class="text">
    <label class="phrase">
      {tr("Paroles", "Lyrics")}
      <textarea
        rows="2"
        maxlength="2000"
        bind:value={lyrics}
        on:input={() => (pending = true)}
        data-testid="lyrics"
        placeholder={tr("Écris ton texte ici…", "Enter your lyrics here…")}></textarea>
    </label>
    <div class="stack">
      <div class="row">
        <label>
          {tr("Diction", "Diction")}<select bind:value={score.language} on:change={() => (pending = true)}>
            <option value="fr">Français</option><option value="en">English</option>
          </select>
        </label>
        <label>
          {tr("Destination", "Target")}<select bind:value={oneLine}>
            <option value={false}>{tr("Tous", "All parts")}</option><option value={true}>{labels[desk]}</option>
          </select>
        </label>
      </div>
      <button class="accent" on:click={setLyrics} data-testid="align-lyrics">
        {tr("Répartir les syllabes", "Align syllables")}
      </button>
    </div>
  </section>
  <p class="hint">
    {tr(
      "Un tiret sépare les syllabes, _ prolonge une voyelle. Sans texte, les voix chantent « la ».",
      "Hyphens split syllables, _ holds a vowel. Empty lyrics give a “la” vocalise."
    )}
  </p>
  <p class="hint" class:warning={words.length > line.notes.length}>
    {labels[desk]} · {words.length}
    {tr("syllabes pour", "syllables for")}
    {line.notes.length} notes.
    {#if words.length > line.notes.length}{tr(
        "Les syllabes en trop ne seront pas chantées.",
        "Extra syllables will not be sung."
      )}
    {:else if words.length && words.length < line.notes.length}{tr(
        "Les notes restantes se taisent.",
        "Remaining notes are silent."
      )}{/if}
  </p>
  <div class="toolbar row">
    <label>
      Passage<select
        data-testid="choir-passage"
        value={passage}
        disabled={busy}
        on:change={(e) => switchPassage(+e.currentTarget.value)}
      >
        {#each piece.tide as b, i}<option value={i}>
            {i + 1} · {"ABC"[b.section]}{drafts[i] ? " ♪" : ""}
          </option>{/each}
      </select>
    </label>
    <button class="listen" data-testid="choir-play" aria-pressed={playing} on:click={play}>
      {playing ? tr("■ Arrêter", "■ Stop") : tr("▶ Diriger", "▶ Conduct")}
    </button>
    <label class="tick">
      <input type="checkbox" bind:checked={backing} />{tr("Avec instruments", "With backing")}
    </label>
    <label class="tick">
      <input
        type="checkbox"
        checked={loopBar}
        on:change={() => {
          stop();
          loopBar = !loopBar;
        }}
        data-testid="bar-loop"
      />{tr("Une mesure", "One bar")}
    </label>
    <label>
      Tempo · {tempo} BPM<input aria-label="Tempo" type="range" min={SLOWEST} max={FASTEST} bind:value={tempo} />
    </label>
    <button
      on:click={tap}
      title={tr("Tape la pulsation pour régler le tempo du morceau", "Tap to set the piece tempo")}
    >
      {tr("Battre", "Tap")}
    </button>
  </div>
  <details class="conduct">
    <summary>{tr("Direction en direct", "Live conducting")} · {tempo} BPM · {Math.round(gesture * 100)} %</summary>
    <div class="row">
      <div
        class="pad"
        role="group"
        aria-label={tr("Geste de direction", "Conducting gesture")}
        on:pointerdown={conduct}
        on:pointermove={conduct}
      >
        <span>{tr("Plus fort", "Louder")} ↑</span><span>{tr("Plus vite", "Faster")} →</span>
        <i style:left={((tempo - SLOWEST) * 100) / (FASTEST - SLOWEST) + "%"} style:bottom={gesture * 100 + "%"}></i>
      </div>
      <label>
        {tr("Volume de répétition", "Rehearsal volume")}<input
          type="range"
          min="0"
          max="1"
          step=".01"
          bind:value={gesture}
        />
      </label>
    </div>
    <p class="hint">
      {tr(
        "Glisse sur la surface pour diriger. Le volume général est temporaire. Les volumes par pupitre et le tempo sont enregistrés.",
        "Drag to conduct. Master volume is for rehearsal. Part levels and tempo are saved."
      )}
    </p>
  </details>
  <div class="row bars">
    <small>{tr("Mesure", "Bar")}</small>
    {#each Array(bars) as _, i}<button aria-pressed={activeBar === i} on:click={() => selectBar(i)}>
        {i + 1}
      </button>{/each}
    <NoteSwitch notes={$names ? (sounding.length ? sounding : current ? [current] : []).map(pitch) : []} />
  </div>
  <div class="sheet" bind:this={sheet} data-testid="choir-sheet">
    {#each score.lines as l, d}
      <div class="staff-row" class:focus={desk === d} class:rest={solo < 0 ? !l.on : solo !== d}>
        <div class="mix">
          <button class="desk" aria-pressed={desk === d} on:click={() => choose(d)}>{labels[d]}</button>
          <div class="toggles">
            <button
              title={tr("Activer ou couper ", "Enable or mute ") + labels[d]}
              aria-pressed={l.on}
              aria-label={tr("Activer ", "Enable ") + labels[d]}
              on:click={() => updateLine(d, { on: !l.on })}
            >
              {l.on ? "♪" : "×"}
            </button>
            <button
              aria-pressed={solo === d}
              aria-label={"Solo " + labels[d]}
              on:click={() => (solo = solo === d ? -1 : d)}
            >
              Solo
            </button>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={l.level}
            aria-label={"Volume " + labels[d]}
            on:input={(e) => updateLine(d, { level: +e.currentTarget.value })}
          />
        </div>
        <div class="part">
          <ChoirStaff
            notes={l.notes}
            low={d >= 2}
            {bar}
            {beat}
            start={activeBar * bar}
            selected={desk === d ? selected : -1}
            {now}
            {pitch}
            pick={(i) => choose(d, i)}
            insert={(at) => insert(d, at)}
          />
        </div>
      </div>
    {/each}
  </div>
  <p class="hint">
    {tr(
      "Sélectionne une note pour la modifier. Un + ajoute une note dans un silence. Solo isole un pupitre pour la répétition.",
      "Select a note to edit it. Use + to add a note in a rest. Solo isolates a part for rehearsal."
    )}
  </p>
  <div class="row edits">
    <label>
      {labels[desk]} · {tr("Voix", "Singers")}<select
        data-testid="singers"
        value={line.count}
        on:change={(e) => updateLine(desk, { count: +e.currentTarget.value })}
      >
        {#each [1, 2, 3, 4] as n}<option value={n}>{n}</option>{/each}
      </select>
    </label>
    {#if current}
      <label>
        {tr("Hauteur", "Pitch")}<select
          data-testid="voice-pitch"
          value={current.midi}
          on:change={(e) => changeNote({ midi: +e.currentTarget.value })}
        >
          {#each Array(57) as _, i}<option value={i + 32}>
              {$names ? pitch({ ...current, midi: i + 32 }) : "MIDI " + (i + 32)}
            </option>{/each}
        </select>
      </label>
      <label>
        {tr("Durée · pas", "Steps")}<select
          value={current.length}
          on:change={(e) => changeNote({ length: +e.currentTarget.value })}
        >
          {#each Array(Math.max(0, (line.notes[selected + 1]?.at ?? size) - current.at)) as _, i}<option
              value={i + 1}
            >
              {i + 1}
            </option>{/each}
        </select>
      </label>
      <label>
        {tr("Syllabe", "Syllable")}<input
          data-testid="syllable"
          maxlength="96"
          value={current.text}
          on:input={(e) => {
            const text = e.currentTarget.value;
            changeNote({ text, sound: syllables(text, score.language).map(ipa).join("").slice(0, 96) });
          }}
        />
      </label>
      <label>
        {tr("Prononciation · API", "Pronunciation · IPA")}<input
          data-testid="phonemes"
          maxlength="96"
          value={current.sound}
          on:input={(e) => changeNote({ sound: e.currentTarget.value })}
        />
      </label>
      <label>
        {tr("Nuance", "Intensity")}<input
          type="range"
          min="0"
          max="1"
          step=".01"
          value={current.strength}
          on:input={(e) => changeNote({ strength: +e.currentTarget.value })}
        />
      </label>
      <label class="tick">
        <input
          type="checkbox"
          checked={current.breath}
          on:change={() => changeNote({ breath: !current.breath })}
        />{tr("Respirer", "Breathe")}
      </label>
      <button on:click={remove}>{tr("Effacer", "Delete")}</button>
    {/if}
  </div>
  {#if current && (current.midi < ranges[desk][0] || current.midi > ranges[desk][1])}<small class="warning">
      {tr("Note hors de la tessiture habituelle du pupitre.", "Outside the usual range of this part.")}
    </small>{/if}
  <div class="row tone">
    <label>
      {tr("Timbre · sombre à clair", "Tone · dark to bright")}
      <input type="range" min="0" max="1" step=".01" value={score.colour ?? 0.5}
        on:input={(event) => (score.colour = event.currentTarget.valueAsNumber)} data-testid="choir-colour" />
    </label>
    <label>Vibrato<input type="range" min="0" max="1" step=".01" bind:value={score.vibrato} /></label>
    <label>{tr("Souffle", "Air")}<input type="range" min="0" max="1" step=".01" bind:value={score.air} /></label>
    <label>
      {tr("Écart entre voix", "Voice spread")}<input
        type="range"
        min="0"
        max="1"
        step=".01"
        bind:value={score.spread}
      />
    </label>
    <button
      on:click={() => {
        score = setText({ ...arrange(piece, passage, score.language), engine: score.engine }, lyrics, score.language);
        pending = false;
        selectBar(0);
      }}
    >
      {tr("Reprendre la mélodie", "Reset from melody")}
    </button>
  </div>
  <details>
    <summary>{tr("Partition, audio et export Osage", "Score, audio and Osage export")}</summary>
    <p class="hint">
      {tr(
        "MusicXML non compressé, 1 à 4 parties monodiques dans l’ordre SATB, à la double croche, sans reprises.",
        "Uncompressed MusicXML, 1–4 monophonic parts in SATB order, sixteenth-note grid, no repeats."
      )}
      {bars}
      {tr("mesures maximum en", "bars maximum in")}
      {piece.meter}.
    </p>
    <div class="row">
      <input
        type="file"
        hidden
        bind:this={file}
        data-testid="import-score"
        accept=".musicxml,.xml"
        on:change={load}
      />
      <button disabled={busy} on:click={() => file.click()}>↑ MusicXML</button>
      <button
        on:click={() => {
          if (pending) setLyrics();
          download(
            "choir.musicxml",
            new Blob([musicXML(score, piece.meter, bars)], { type: "application/vnd.recordare.musicxml+xml" })
          );
        }}
      >
        ↓ MusicXML
      </button>
      <button disabled={busy} on:click={() => exportAudio(false)}>↓ WAV</button>
      <button disabled={busy || seconds > 5} on:click={() => exportAudio(true)}>↓ Osage JSON</button>
    </div>
    <p class="hint">
      {tr(
        "L’audio suit la répétition, y compris le solo. Pour Osage, sélectionne une mesure de 5 s maximum.",
        "Audio follows rehearsal, including solo. For Osage, select a bar of up to 5 s."
      )}
    </p>
  </details>
  {#if status}<p role="status">{status}</p>{/if}
  {#if score.engine === "neural"}
    <p class="hint source">
      {tr("Modèle acoustique Museeka dérivé de", "Museeka acoustic model derived from")}
      <a
        href="https://huggingface.co/rhasspy/piper-voices/blob/8d2c956a41f53fda9e69322732b123196795ab29/fr/fr_FR/siwis/medium/MODEL_CARD"
        target="_blank"
        rel="noreferrer"
      >
        Piper SIWIS
      </a>
      · Yamagishi, Honnet, Garner &amp; Lazaridis ·
      <a href="https://doi.org/10.7488/ds/1705" target="_blank" rel="noreferrer">SIWIS</a>
      (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)
    </p>
  {/if}
  <div class="row foot">
    <small>
      {tr(
        "Synthèse locale · Le tempo s’applique au morceau entier.",
        "Local synthesis · Tempo applies to the entire piece."
      )}
    </small>
    {#if piece.tide[passage].choir}<button disabled={busy} on:click={() => commit(true)}>
        {tr("Retirer le chœur de ce passage", "Remove choir from this passage")}
      </button>{/if}
  </div>
</dialog>

<style>
  .choir {
    width: min(1080px, 97vw);
    max-width: 97vw;
    max-height: 95dvh;
    box-sizing: border-box;
    overflow: auto;
    margin: auto;
    padding: 0 clamp(14px, 2.4vw, 28px) 18px;
    overscroll-behavior: contain;
    border: 1px solid #53658b;
    border-radius: 22px;
    background: linear-gradient(140deg, #19294c, #0b1330 64%);
    font-size: 14px;
  }
  .choir::backdrop {
    background: #030721bf;
    backdrop-filter: blur(6px);
  }
  header,
  .row,
  .text,
  .toggles {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 3;
    background: #142143f5;
    padding: 14px 0 12px;
    box-shadow: 0 0 0 1px #142143;
    backdrop-filter: blur(9px);
    margin-bottom: 14px;
  }
  .title,
  .phrase {
    flex: 1;
  }
  .choir h1 {
    font-size: clamp(22px, 3vw, 32px);
  }
  .choir button,
  .choir select,
  .choir input:not([type]),
  textarea {
    min-height: 36px;
    border-radius: 12px;
    padding: 0 12px;
    font-size: 14px;
  }
  .choir .main {
    border-radius: 30px;
    min-height: 41px;
  }
  .choir select,
  .choir input:not([type]),
  textarea {
    background: #0c1530;
    border: 1px solid #677ca075;
    color: var(--ink);
    max-width: 100%;
    box-sizing: border-box;
  }
  .choir select {
    padding-right: 4px;
  }
  .choir label,
  .stack {
    display: grid;
    gap: 5px;
    min-width: 0;
    font-size: 13px;
    color: #e9eafa;
  }
  .choir .tick {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .stack {
    gap: 9px;
  }
  .stack label {
    flex: 1;
  }
  textarea {
    font: inherit;
    font-size: 16px;
    line-height: 1.4;
    resize: vertical;
    padding: 10px 12px;
    width: 100%;
    min-height: 78px;
  }
  .phrase {
    min-width: min(280px, 100%) !important;
  }
  .choir .hint {
    font-size: 13px;
    color: #c4cde0;
    margin: 6px 0;
  }
  .choir .warning,
  .choir [role="status"] {
    color: var(--ember);
  }
  .choir .accent,
  .choir [aria-pressed="true"]:not(.desk) {
    background: #99e2d9;
    color: #0b1836;
    border-color: #99e2d9;
  }
  .choir .accent:hover:enabled,
  .choir [aria-pressed="true"]:hover:enabled:not(.desk) {
    background: #adebe4;
  }
  .engines {
    margin: 0 0 15px;
    gap: 6px 14px;
  }
  .engines small,
  .choir .source {
    font-size: 12px;
  }
  .source a {
    color: #a3e9de;
  }
  .choices {
    display: inline-flex;
    padding: 3px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: #09132e;
  }
  .choices button {
    border: none;
    min-height: 34px;
    border-radius: 10px;
    font-weight: 500;
  }
  .toolbar {
    padding: 12px 0;
    border-top: 1px solid var(--line);
    margin-top: 10px;
    justify-content: space-between;
  }
  .choir .listen {
    color: var(--ember);
    border-color: #fbd58280;
    min-width: 106px;
  }
  .conduct {
    padding: 0;
    margin: 0 0 9px;
  }
  .conduct summary {
    font-size: 14px;
    color: #a3e9de;
  }
  .pad {
    height: 92px;
    flex: 1 1 215px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    touch-action: none;
    cursor: crosshair;
    position: relative;
    user-select: none;
    background:
      linear-gradient(#44898950, transparent), repeating-linear-gradient(90deg, #a5c3db36 0 1px, transparent 1px 10%),
      repeating-linear-gradient(0deg, #a5c3db36 0 1px, transparent 1px 25%);
    border: 1px solid #7486aa;
    border-radius: 10px;
  }
  .pad span {
    margin: 10px;
    color: #c2dae9;
    font-size: 13px;
  }
  .pad i {
    position: absolute;
    transform: translate(-50%, 50%);
    width: 14px;
    height: 14px;
    background: var(--ember);
    border-radius: 50%;
    box-shadow: 0 0 12px #ffd98a88;
  }
  .bars {
    gap: 6px;
    margin-bottom: 10px;
  }
  .bars button {
    padding: 0;
    min-width: 31px;
    min-height: 31px;
    border-radius: 50%;
  }
  .bars :global(.pitch-display) {
    margin-left: auto;
  }
  .sheet {
    border: 1px solid #52617d96;
    border-radius: 15px;
    overflow: auto;
    background: #08112a;
  }
  .staff-row {
    display: grid;
    grid-template-columns: 106px 1fr;
    min-width: 730px;
    border-bottom: 1px solid #36476699;
  }
  .staff-row:last-child {
    border: none;
  }
  .staff-row.focus {
    background: #22385a69;
  }
  .mix {
    position: sticky;
    left: 0;
    z-index: 1;
    padding: 4px 9px;
    display: grid;
    gap: 1px;
    background: #142341;
    border-right: 1px solid #394967;
  }
  .mix .desk {
    color: #e1e9fd;
    font-size: 15px;
    min-height: 25px;
    padding: 0;
    border: none;
    text-align: left;
  }
  .mix .desk[aria-pressed="true"] {
    color: var(--ember);
    font-weight: 700;
  }
  .mix input[type="range"] {
    width: 100%;
    margin: 0;
    min-width: 0;
  }
  .toggles {
    gap: 5px;
  }
  .toggles button {
    padding: 0 8px;
    min-height: 28px;
    font-size: 13px;
    border-radius: 9px;
  }
  .rest .part {
    opacity: 0.44;
  }
  .edits,
  .tone,
  .foot {
    margin-top: 14px;
    align-items: end;
    justify-content: space-between;
  }
  .edits input:not([type="checkbox"]) {
    width: 94px;
  }
  .edits label.tick {
    min-height: 36px;
  }
  .tone,
  .foot,
  details {
    padding: 14px 0 0;
    border-top: 1px solid var(--line);
  }
  details {
    margin-top: 16px;
  }
  summary {
    cursor: pointer;
    color: var(--ember);
    font-size: 15px;
    line-height: 32px;
  }
  .foot {
    align-items: center;
    gap: 14px;
  }
  @media (max-width: 660px) {
    .choir {
      max-height: 98dvh;
      padding: 0 12px 12px;
      border-radius: 15px;
    }
    .choir header {
      gap: 6px;
      margin-bottom: 8px;
      padding: 9px 0;
    }
    .choir header button {
      padding: 0 9px;
      font-size: 13px;
    }
    .choir h1 {
      font-size: 19px;
    }
    .title small {
      display: block;
      max-width: 114px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 12px;
    }
    .stack {
      width: 100%;
      grid-template-columns: 1fr 95px;
      align-items: end;
    }
    .stack .row {
      gap: 5px;
    }
    .stack .accent {
      padding: 0 4px;
      min-height: 44px;
    }
    .bars :global(.pitch-display) {
      width: 100%;
    }
    .choir .toolbar {
      gap: 7px;
    }
    .edits,
    .tone {
      justify-content: start;
      gap: 12px;
    }
    .mix {
      padding: 5px;
    }
    .staff-row {
      grid-template-columns: 92px 1fr;
    }
  }
</style>
