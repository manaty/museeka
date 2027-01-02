<script lang="ts">
  import NoteSwitch from "./NoteSwitch.svelte";
  import { noteDisplay, inPassage } from "./notes";
  import { onMount } from "svelte";
  import { z } from "zod";
  import {
    available,
    dynamic,
    intentions,
    neutral,
    phrasesOf,
    profileSchema,
    putPhrase,
    type Phrase,
    type Scope,
    type Technique
  } from "../../compose/expression";
  import { perform } from "../../compose/perform";
  import { layersOf, type Piece } from "../../compose/piece";
  import { barOf, stepSeconds, unswung, swung } from "../../compose/rhythm";
  import { Player } from "../../compose/sound/player";
  import { CHOICES, type PartId, type VoiceId } from "../../compose/voices";
  import { downloadJson, downloadText } from "../storage";
  import { takePhrase } from "../sound/capture";
  import { creditsOf } from "./gameKit";
  import { initial, listen, moods, techniques, tr } from "./interpret";
  import { words } from "./words";

  const names = noteDisplay();

  export let piece: Piece;
  export let passage: number;
  export let apply: (value: Piece) => void;
  export let close: () => void;
  let dialog: HTMLDialogElement;
  let rollWidth = 0;
  let draft = piece;
  let id: PartId = piece.parts.find((p) => p.id === "melody")?.id ?? piece.parts[0].id;
  let scope: Scope = "passage";
  let p = initial(draft, passage, id, scope);
  let selected = 0;
  let plain = false;
  let solo = false;
  let playing = false;
  let busy = false;
  let status = "";
  let cursor = -1;
  let dirty = false;
  let profileName = "";
  const key = "museeka.interpretation.v1";
  const profilesSchema = z.array(z.object({ name: z.string().min(1).max(50), profile: profileSchema }));
  let profiles: z.infer<typeof profilesSchema> = [];
  const player = new Player(() => programme);
  const failed = () => {
    stop();
    status = tr("Lecture indisponible.", "Playback unavailable.");
  };
  onMount(() => {
    dialog.showModal();
    try {
      profiles = profilesSchema.parse(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      status = tr("Profils indisponibles.", "Profiles unavailable.");
    }
    const timer = setInterval(() => {
      const pos = player.position();
      cursor =
        pos === null
          ? -1
          : (unswung(draft.meter, draft.swing, pos + swung(draft.meter, draft.swing, p.from)) - p.from) /
            (p.to - p.from);
    }, 35);
    return () => {
      clearInterval(timer);
      player.stop();
    };
  });

  $: block = draft.tide[passage];
  $: bar = barOf(draft.meter);
  $: size = bar * draft.sections[block.section].chords.length;
  $: part = draft.parts.find((v) => v.id === id)!;
  $: options = available(part.voice, !!part.recipe);
  $: active = layersOf(draft)
    .slice(0, block.level)
    .some((v) => v.id === id);
  $: edited = dirty ? putPhrase(draft, passage, id, scope, p) : draft;
  $: programme = listen(edited, passage, id, p, solo, plain);
  $: seconds = programme.performance.length * stepSeconds(draft.meter, draft.tempo);
  $: if (programme && playing) void player.refresh().catch(failed);
  $: notes = noteMap(draft, passage, id, p.from, p.to);
  $: current = notes[selected];
  $: pitch = (n: typeof current) => inPassage(draft, passage, n.at, n.midi);
  $: labeled = $names && id !== "drums";
  $: played = cursor < 0 ? (current ? [current] : []) : notes.filter(n => n.x <= cursor * 100 && cursor * 100 < n.x + n.width);
  $: points = Array.from({ length: 9 }, (_, i) => dynamic(p, i / 8));
  $: path = points.map((v, i) => [i * 100, 145 - 130 * v].join(",")).join(" ");
  $: overrides =
    (scope !== "passage" && phrasesOf(draft, passage, id, "passage").some((v) => v.from < p.to && p.from < v.to)) ||
    (scope === "part" && phrasesOf(draft, passage, id, "section").length > 0);

  function noteMap(value: Piece, index: number, partId: PartId, from: number, to: number) {
    const raw = perform({
      ...value,
      swing: undefined,
      tide: [{ ...value.tide[index], level: value.parts.length }],
      parts: value.parts.map((v) => ({ ...v, on: v.on || v.id === partId }))
    });
    const seen = new Map<number, number>();
    const notes = raw.sounds.filter((s) => s.part === partId && s.at >= from && s.at < to);
    const low = Math.min(...notes.map((s) => s.midi));
    const span = Math.max(6, Math.max(...notes.map((s) => s.midi)) - low);
    return notes.map((n) => {
      const finger = seen.get(n.at) ?? 0;
      seen.set(n.at, finger + 1);
      return {
        ...n,
        finger,
        x: (100 * (n.at - from)) / (to - from),
        width: (100 * Math.min(n.length, to - n.at)) / (to - from),
        y: 77 - (61 * (n.midi - low)) / span
      };
    });
  }
  function markOf(phrase: Phrase, n: typeof current) {
    return phrase.marks.find((m) => m.at === n.at && m.finger === n.finger)?.technique ?? "auto";
  }
  function mark(technique: Technique) {
    const marks = p.marks.filter((m) => m.at !== current.at || m.finger !== current.finger);
    if (technique !== "auto") marks.push({ at: current.at, finger: current.finger, technique });
    change({ marks });
  }
  function change(patch: Partial<Phrase>) {
    p = { ...p, ...patch };
    dirty = true;
    plain = false;
    status = "";
  }
  function stop() {
    player.stop();
    playing = false;
    cursor = -1;
  }
  function play() {
    status = "";
    playing = true;
    void player.play().catch(failed);
  }
  function select(next: number, track: PartId, target: Scope, at = 0) {
    stop();
    draft = edited;
    passage = next;
    id = track;
    scope = target;
    p = initial(draft, passage, id, scope, at);
    dirty = plain = false;
    selected = 0;
    status = "";
  }
  function changeScope(target: Scope) {
    if (!dirty) return select(passage, id, target, p.from);
    stop();
    scope = target;
    if (scope === "part") p = { ...p, from: 0, to: size, marks: [] };
    selected = 0;
  }
  function voice(value: string) {
    stop();
    const original = piece.parts.find((v) => v.id === id)!;
    draft = {
      ...draft,
      parts: draft.parts.map((v) =>
        v.id !== id
          ? v
          : {
              ...v,
              voice: value === "custom" ? original.voice : (value as VoiceId),
              recipe: value === "custom" ? original.recipe : undefined
            }
      )
    };
    selected = 0;
  }
  function reset() {
    stop();
    draft = putPhrase(draft, passage, id, scope, p, true);
    dirty = plain = false;
    p = initial(draft, passage, id, scope, p.from);
    selected = 0;
  }
  function bounds(from: number, to: number) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > size || from >= to) return;
    stop();
    selected = 0;
    p = { ...p, from, to };
  }
  let priorPoint: number | null = null;
  function draw(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    if (e.type === "pointerdown") {
      priorPoint = null;
      el.setPointerCapture(e.pointerId);
    }
    if (!el.hasPointerCapture(e.pointerId)) return;
    const box = el.getBoundingClientRect();
    const i = Math.min(8, Math.max(0, Math.round((8 * (e.clientX - box.left)) / box.width)));
    const level = Math.max(0, Math.min(1, (145 - (160 * (e.clientY - box.top)) / box.height) / 130));
    const curve = points.slice();
    if (priorPoint !== null && priorPoint !== i) {
      for (let j = Math.min(priorPoint, i) + 1; j < Math.max(priorPoint, i); j++) {
        curve[j] = points[priorPoint] + ((level - points[priorPoint]) * (j - priorPoint)) / (i - priorPoint);
      }
    }
    priorPoint = i;
    curve[i] = level;
    change({ curve });
  }
  function storeProfile(remove = false) {
    const name = profileName.trim();
    const next = profiles.filter((v) => v.name !== name);
    if (!remove) next.push({ name, profile: profileSchema.parse(p) });
    try {
      localStorage.setItem(key, JSON.stringify(next));
      profiles = next;
      status = remove ? tr("Profil supprimé.", "Profile deleted.") : tr("Profil enregistré.", "Profile saved.");
    } catch {
      status = tr("Stockage indisponible.", "Storage unavailable.");
    }
  }
  async function send() {
    busy = true;
    try {
      const recipe = await takePhrase(programme);
      downloadJson(recipe.name + ".museeka.json", recipe);
    } catch {
      status = tr("Impossible d’exporter cet extrait.", "Unable to export this excerpt.");
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="kit phrasing" aria-labelledby="interpret-title" on:cancel|preventDefault={close}>
  <header>
    <div>
      <small>{piece.name || words.start.untitled} · {piece.tempo} BPM</small>
      <h1 id="interpret-title">{tr("Interpréter", "Interpret")}</h1>
    </div>
    <button on:click={close}>{tr("Annuler", "Cancel")}</button>
    <button class="main" on:click={() => apply(edited)} data-testid="apply-expression">
      {tr("Appliquer", "Apply")}
    </button>
  </header>
  <div class="row">
    <label>
      {tr("Passage", "Passage")}<select value={passage} on:change={(e) => select(+e.currentTarget.value, id, scope)}>
        {#each draft.tide as b, i}<option value={i}>{i + 1} · {"ABC"[b.section]}</option>{/each}
      </select>
    </label>
    <label>
      {tr("Partie", "Part")}<select
        value={id}
        on:change={(e) => select(passage, e.currentTarget.value as PartId, scope)}
      >
        {#each draft.parts as v}<option value={v.id}>{words.tide.parts[v.id]}</option>{/each}
      </select>
    </label>
    <label>
      {tr("Instrument de la partie", "Part instrument")}
      <select
        data-testid="express-voice"
        value={part.recipe ? "custom" : part.voice}
        on:change={(e) => voice(e.currentTarget.value)}
      >
        {#if piece.parts.find((v) => v.id === id)?.recipe}<option value="custom">
            {piece.parts.find((v) => v.id === id)?.recipe?.name}
          </option>{/if}
        {#each CHOICES[id] as v}<option value={v}>{words.tide.voices[v]}</option>{/each}
      </select>
    </label>
    <label>
      {tr("Appliquer à", "Apply to")}<select
        data-testid="scope"
        value={scope}
        on:change={(e) => changeScope(e.currentTarget.value as Scope)}
      >
        <option value="passage">{tr("Ce passage", "This passage")}</option>
        <option value="section">{tr("Toutes les reprises", "All repeats")} · {"ABC"[block.section]}</option>
        <option value="part">{tr("Toute la partie", "Whole part")}</option>
      </select>
    </label>
  </div>
  {#if !active}<small>
      {tr(
        "Cette partie est au repos dans ce passage. Elle joue ici pour l’essai.",
        "This part rests in this passage. It plays here for preview."
      )}
    </small>{/if}
  {#if overrides}<small>
      {tr(
        "Les réglages plus précis restent prioritaires. Efface-les dans le passage pour entendre le profil général.",
        "Local settings take priority. Clear them in the passage to hear the overall profile."
      )}
    </small>{/if}
  <div class="moods">
    {#each intentions as mood}
      <button
        data-testid={"mood-" + mood}
        aria-pressed={p.mood === mood}
        on:click={() => change({ mood, curve: undefined })}
      >
        {moods[mood]}
      </button>
    {/each}
  </div>
  <div class="listen">
    <button
      class="listen-button"
      disabled={!programme.performance.sounds.length}
      data-testid="phrase-play"
      on:click={() => (playing ? stop() : play())}
    >
      {playing ? tr("■ Arrêter", "■ Stop") : tr("▶ Boucle", "▶ Loop")}
    </button>
    <button aria-pressed={plain} data-testid="phrase-ab" on:click={() => (plain = !plain)}>
      {plain ? tr("A · Sans expression", "A · Bypass") : tr("B · Interprété", "B · Expressive")}
    </button>
    <label><input type="checkbox" bind:checked={solo} /> Solo</label>
    <NoteSwitch notes={labeled ? played.map(pitch) : []} />
    <span>{seconds.toFixed(1)} s</span>
  </div>
  {#if scope !== "part"}
    <div class="bars">
      <span>{tr("Mesures", "Bars")}</span>
      {#each Array(size / bar) as _, i}
        <button
          aria-pressed={p.from === i * bar && p.to === (i + 1) * bar}
          on:click={() => {
            select(passage, id, scope, i * bar);
            bounds(i * bar, (i + 1) * bar);
          }}
        >
          {i + 1}
        </button>
      {/each}
      <button
        aria-pressed={p.from === 0 && p.to === size}
        on:click={() => {
          select(passage, id, scope);
          bounds(0, size);
        }}
      >
        {tr("Tout", "All")}
      </button>
    </div>
  {/if}
  <div class="score">
    <div class="roll" bind:clientWidth={rollWidth}>
      {#each notes as n, i}
        <button
          class:marked={markOf(p, n) !== "auto"}
          class:chosen={i === selected && scope !== "part"}
          disabled={scope === "part"}
          aria-label={tr("Note ", "Note ") + (i + 1) + (labeled ? " · " + pitch(n) : "") + " · MIDI " + n.midi}
          title={labeled ? pitch(n) + " · MIDI " + n.midi : undefined}
          style:left={n.x + "%"}
          style:top={n.y + "%"}
          style:width={n.width + "%"}
          on:click={() => (selected = i)}
        >{#if labeled && n.width * rollWidth / 100 >= pitch(n).length * 7 + 6}<span class="roll-name">{pitch(n)}</span>{/if}</button>
      {:else}<small>{tr("Aucune note dans cet intervalle.", "No notes in this range.")}</small>{/each}
    </div>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="curve" on:pointerdown={draw} on:pointermove={draw}>
      <svg viewBox="0 0 800 160" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={"0,160 " + path + " 800,160"} fill="#73e1d919" />
        <polyline points={path} fill="none" stroke="#89e0d6" stroke-width="3" />
        {#each points as v, i}<circle cx={i * 100} cy={145 - v * 130} r="5" fill="#b3f6ed" />{/each}
      </svg>
      {#each points as v, i}
        <input
          type="range"
          aria-label={tr("Intensité au point ", "Intensity at point ") + (i + 1)}
          min="0"
          max="1"
          step=".01"
          value={v}
          style:left={i * 12.5 + "%"}
          on:input={(e) => change({ curve: points.map((n, j) => (i === j ? +e.currentTarget.value : n)) })}
        />
      {/each}
    </div>
    {#if cursor >= 0}<i style:left={cursor * 100 + "%"}></i>{/if}
  </div>
  {#if !options.includes(p.technique) || p.marks.some((m) => !options.includes(m.technique))}
    <small>
      {tr(
        "Les techniques indisponibles sur cet instrument suivent le jeu automatique.",
        "Unavailable techniques use automatic phrasing on this instrument."
      )}
    </small>
  {/if}
  <small>
    {tr(
      "Touche une note pour préciser son jeu. Dessine la courbe d’intensité sous les notes.",
      "Select a note to change its attack. Draw the intensity curve below the notes."
    )}
  </small>
  <div class="row">
    <label>
      {tr("Force", "Strength")} · {Math.round(p.amount * 100)} %<input
        type="range"
        min="0"
        max="1"
        step=".01"
        value={p.amount}
        on:input={(e) => change({ amount: +e.currentTarget.value })}
      />
    </label>
    <label>
      {tr("Sommet", "Peak")} · {Math.round(p.peak * 100)} %<input
        type="range"
        min=".05"
        max=".95"
        step=".01"
        value={p.peak}
        on:input={(e) => change({ peak: +e.currentTarget.value, curve: undefined })}
      />
    </label>
    <label>
      {tr("Jeu de la phrase", "Phrase technique")}<select
        data-testid="technique"
        value={options.includes(p.technique) ? p.technique : "auto"}
        on:change={(e) => change({ technique: e.currentTarget.value as Technique })}
      >
        {#each options as t}<option value={t}>{techniques[t]}</option>{/each}
      </select>
    </label>
    {#if current && scope !== "part"}
      <label>
        Note {selected + 1}{#if labeled} · {pitch(current)} · MIDI {current.midi}{/if}<select
          data-testid="mark"
          value={options.includes(markOf(p, current)) ? markOf(p, current) : "auto"}
          on:change={(e) => mark(e.currentTarget.value as Technique)}
        >
          {#each options as t}<option value={t}>
              {t === "auto" ? tr("Comme la phrase", "Follow phrase") : techniques[t]}
            </option>{/each}
        </select>
      </label>
    {/if}
  </div>
  <div class="bounds">
    <button on:click={() => change({ curve: points.map((_, i) => 0.19 + i * 0.08) })}>Crescendo</button>
    <button on:click={() => change({ curve: points.map((_, i) => 0.83 - i * 0.08) })}>Diminuendo</button>
    {#if scope !== "part"}
      <label>
        {tr("Du pas", "From step")}<select
          data-testid="from"
          value={p.from}
          on:change={(e) => bounds(+e.currentTarget.value, p.to)}
        >
          {#each Array(p.to) as _, i}<option value={i}>{i + 1}</option>{/each}
        </select>
      </label>
      <label>
        {tr("au pas", "to step")}<select
          data-testid="to"
          value={p.to}
          on:change={(e) => bounds(p.from, +e.currentTarget.value)}
        >
          {#each Array(size - p.from) as _, i}<option value={p.from + i + 1}>{p.from + i + 1}</option>{/each}
        </select>
      </label>
      {#each phrasesOf(draft, passage, id, scope).filter((v) => v.from < size) as range}
        <button on:click={() => select(passage, id, scope, range.from)}>{range.from + 1}–{range.to}</button>
      {/each}
    {/if}
    <button on:click={reset}>{tr("Effacer l’interprétation", "Clear expression")}</button>
  </div>
  <details>
    <summary>{tr("Mes profils et export Osage", "My profiles and Osage export")}</summary>
    <div class="bounds">
      <input
        type="text"
        aria-label={tr("Nom du profil", "Profile name")}
        placeholder={tr("Nom du profil", "Profile name")}
        maxlength="50"
        bind:value={profileName}
      />
      <button disabled={!profileName.trim()} on:click={() => storeProfile()}>
        {tr("Enregistrer le profil", "Save profile")}
      </button>
      {#if profiles.some((v) => v.name === profileName.trim())}<button on:click={() => storeProfile(true)}>
          {tr("Supprimer", "Delete")}
        </button>{/if}
      {#each profiles as v}
        <button
          on:click={() => {
            profileName = v.name;
            change({ ...v.profile, curve: v.profile.curve });
          }}
        >
          {v.name}
        </button>
      {/each}
    </div>
    <div class="bounds">
      <button disabled={busy || seconds > 5 || !programme.performance.sounds.length} on:click={send}>
        ↓ Osage JSON
      </button>
      <button on:click={() => downloadText("CREDITS.txt", creditsOf(programme.piece))}>
        {tr("Crédits", "Credits")}
      </button>
      <small>
        {tr(
          "Extrait audio autonome de 5 s maximum. Raccourcis la sélection si nécessaire.",
          "Self-contained audio up to 5 seconds. Shorten the selection if needed."
        )}
      </small>
    </div>
  </details>
  {#if status}<div role="status">{status}</div>{/if}
</dialog>

<style>
  .phrasing {
    width: min(936px, 96vw);
    max-width: 96vw;
    max-height: 94dvh;
    box-sizing: border-box;
    margin: auto;
    overflow: auto;
    padding: clamp(14px, 3vw, 30px);
    border-radius: 24px;
    border: 1px solid #506183;
    background: linear-gradient(135deg, #182648, #0b1230 60%);
    color: var(--ink);
    box-shadow: 0 22px 80px #0008;
    overscroll-behavior: contain;
    text-align: left;
  }
  .phrasing::backdrop {
    background: #02091cbb;
    backdrop-filter: blur(7px);
  }
  header,
  .row,
  .moods,
  .listen,
  .bounds {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  header div {
    flex: 1;
  }
  .phrasing h1 {
    font-size: clamp(26px, 4vw, 36px);
    line-height: 1.2;
  }
  .phrasing label {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    color: #f2eee0;
  }
  .row label {
    display: grid;
    grid-template-rows: auto 42px;
    flex: 1 1 142px;
    min-width: 0;
  }
  .row {
    margin-top: 14px;
  }
  .phrasing input,
  .phrasing select {
    accent-color: #9de2dc;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .phrasing select,
  .phrasing input[type="text"] {
    font-size: 15px;
    color: #fff6e6;
    padding: 7px 10px;
    background: #101735;
    border: 1px solid var(--line);
    border-radius: 10px;
    height: 42px;
  }
  .phrasing button {
    font-size: 14px;
    padding: 0 14px;
    min-height: 38px;
  }
  .phrasing button:disabled {
    opacity: 0.5;
  }
  .moods {
    gap: 6px;
    margin: 16px 0;
  }
  .moods button {
    flex: 1 0 auto;
    padding: 0 11px;
  }
  .phrasing [aria-pressed="true"],
  .phrasing [aria-pressed="true"]:hover:enabled {
    background: #9de2dc;
    color: #092337;
    border-color: #9de2dc;
  }
  .listen {
    margin-bottom: 10px;
  }
  .listen span {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    color: #bcd0ee;
  }
  .phrasing .listen-button {
    color: #ffdb92;
    border-color: #ffdb9280;
  }
  .bars {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin: 10px 0;
    align-items: center;
    color: var(--ink-soft);
    font-size: 14px;
  }
  .bars button {
    min-height: 30px;
    padding: 0 9px;
    min-width: 30px;
  }
  .score {
    position: relative;
    overflow: hidden;
    margin: 0 0 5px;
    border: 1px solid var(--line);
    border-radius: 14px;
    background: repeating-linear-gradient(to right, #aecbec12 0 1px, transparent 1px 12.5%), #080f28;
  }
  .score i {
    display: block;
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: white;
    box-shadow: 0 0 9px #fff9;
    pointer-events: none;
  }
  .roll {
    position: relative;
    height: 112px;
    display: grid;
    place-items: center;
  }
  .phrasing .roll button {
    position: absolute;
    min-height: 0;
    height: 17px;
    border: 2px solid #080f28;
    min-width: 4px;
    padding: 0;
    background: #b3beeb;
    border-radius: 7px;
  }
  .roll-name { display:block; color:#091433; font:700 11px/11px system-ui; pointer-events:none; }
  .phrasing .roll button.marked {
    background: #96ece1;
  }
  .phrasing .roll button.chosen,
  .phrasing .roll button:hover:enabled {
    background: #ffdb91;
    box-shadow: 0 0 9px #ffc7597a;
  }
  .curve {
    position: relative;
    touch-action: none;
    cursor: crosshair;
    height: 100px;
    border-top: 1px solid var(--line);
  }
  .curve svg {
    width: 100%;
    height: 100%;
    stroke: none;
  }
  .curve input {
    position: absolute;
    top: 0;
    width: 10px;
    height: 99%;
    writing-mode: vertical-lr;
    direction: rtl;
    pointer-events: none;
    opacity: 0;
    transform: translateX(-50%);
  }
  .curve input:focus-visible {
    opacity: 1;
  }
  details {
    border-top: 1px solid var(--line);
    padding-top: 14px;
  }
  summary {
    cursor: pointer;
    color: #b3f6ed;
  }
  .bounds {
    margin: 12px 0;
  }
  .bounds label {
    white-space: nowrap;
  }
  .bounds select {
    width: auto;
  }
  .bounds small {
    flex: 1 1 230px;
  }
  @media (max-width: 580px) {
    .phrasing {
      padding: 14px;
      max-height: 98dvh;
    }
    .row label {
      flex: 1 1 44%;
    }
    .phrasing button {
      font-size: 13px;
      padding: 0 9px;
    }
    .moods {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .moods button {
      padding: 0 1px;
      font-size: clamp(10px, 3.1vw, 13px);
    }
    .listen {
      gap: 6px;
    }
    .roll {
      height: 94px;
    }
    .curve {
      height: 78px;
    }
    header div {
      flex-basis: 100%;
    }
  }
</style>
