<script lang="ts">
  import type { InstrumentId, SoundObject, SoundObjectVisual } from "../../core/types";
  import { glowColorFor } from "../../graphics/palette";
  import { instrumentIds, instrumentName, shapeIds, shapeName } from "../../ui/names";
  import { noteLabel } from "../../ui/tracks";
  import { notesOf } from "./check";
  import { words } from "./words";

  export let stone: SoundObject;
  export let visits: number | null;
  export let onListen: () => void;
  export let onLook: (look: Partial<SoundObjectVisual>) => void;
  export let onLikewise: () => void;
  export let onVoice: (instrument: InstrumentId) => void;
  export let onRemove: () => void;
  export let onClose: () => void;

  $: labels = notesOf(stone.audio).flatMap((note) => noteLabel(note) ?? []);
  const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement | HTMLSelectElement).value;
  const pickShape = (event: Event) => onLook({ model: valueOf(event) as SoundObjectVisual["model"] });
  const pickVoice = (event: Event) => onVoice(valueOf(event) as InstrumentId);
</script>

<section class="stone" data-testid="stone-card">
  <header>
    <h2 style={stone.singsFor && `--voice: #${glowColorFor(stone).getHexString()}`}>
      {#each labels as { name, hue }}<span style={`--hue: ${hue}`}>{name}</span>{:else}<span>{words.drum}</span>{/each}
    </h2>
    <button class="round" on:click={onClose} aria-label={words.close}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
  </header>
  <p class="aside">{visits === null ? "" : `${words.visits(visits)}. `}{words.dragStone}</p>

  <div class="options">
    <label>
      {words.shape}
      <select value={stone.visual.model} on:change={pickShape} data-testid="stone-shape">
        {#each shapeIds as id}<option value={id}>{shapeName(id)}</option>{/each}
      </select>
    </label>
    <label>
      {words.color}
      <input type="color" value={stone.visual.color} on:change={(event) => onLook({ color: valueOf(event) })} />
    </label>
    {#if stone.audio.generator !== "percussion"}
      <label class="wide">
        {words.instrument}
        <select value={stone.audio.instrument} on:change={pickVoice} data-testid="stone-voice">
          {#each instrumentIds as id}<option value={id}>{instrumentName(id)}</option>{/each}
        </select>
      </label>
    {/if}
  </div>
  {#if stone.audio.generator === "note" || stone.singsFor}
    <button class="link" on:click={onLikewise}>{words.likewise(instrumentName(stone.singsFor ?? stone.audio.instrument))}</button>
  {/if}

  <div class="pair">
    <button on:click={onListen}>{words.listen}</button>
    <button on:click={onRemove} data-testid="remove-stone">{words.remove}</button>
  </div>
</section>
