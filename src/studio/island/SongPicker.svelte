<script lang="ts">
  import { instrumentIds, instrumentName } from "../../ui/names";
  import { formatTime, trackInfo } from "../../ui/tracks";
  import { SONG_FILES } from "../hearing/ear";
  import type { Tape } from "../hearing/tape";
  import VideoLink from "../hearing/VideoLink.svelte";
  import type { StoredMidi } from "../storage";
  import { firefliesFor, type Recipe } from "./grow";
  import { words } from "./words";

  export let library: StoredMidi[];
  export let recipe: Recipe;
  /** Null when no land was sculpted on the Scene page. */
  export let ownLand: { chosen: boolean; toggle: () => void } | null;
  export let onGrow: () => void;
  export let onFiles: (files: File[]) => void;
  export let onTape: (tape: Tape) => void;
  /** Absent when there is no island to go back to. */
  export let onBack: (() => void) | null;

  const LENGTHS = [30, 60, 90, 120];
  const spoken = (seconds: number) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ""}`);

  $: fireflies = firefliesFor(library.filter(({ id }) => recipe.songs.includes(id)).map(({ score }) => score), recipe);

  function toggle(id: string) {
    const { songs } = recipe;
    recipe = { ...recipe, songs: songs.includes(id) ? songs.filter((song) => song !== id) : [...songs, id] };
  }

  function pickFiles(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    onFiles([...(input.files ?? [])]);
    input.value = "";
  }
</script>

<h1>{words.ask}</h1>
<p class="aside" aria-live="polite" data-testid="ask-hint">{words.askHint(fireflies)}</p>

<ul class="songs" data-testid="song-choices">
  {#each library as { id, track, score, composed } (id)}
    {@const { title, composer } = trackInfo({ id: track ?? id, name: score.name })}
    <li>
      <label>
        <input type="checkbox" checked={recipe.songs.includes(id)} on:change={() => toggle(id)} />
        <span class="song"><strong>{title}</strong>{#if composer || composed}<small>{composer || words.composed}</small>{/if}</span>
        <time>{formatTime(score.duration)}</time>
      </label>
    </li>
  {/each}
</ul>

<p class="adding">
  <label class="link">
    <input class="visually-hidden" type="file" accept={SONG_FILES} multiple on:change={pickFiles} data-testid="add-midi" />{words.addMidi}</label>
  <span class="drop">{words.dropHint}</span>
</p>
<VideoLink {onTape} />

<div class="options">
  <label>
    {words.length}
    <select bind:value={recipe.length}>
      {#each LENGTHS as seconds}<option value={seconds}>{spoken(seconds)}</option>{/each}
      <option value={null}>{words.wholeSong}</option>
    </select>
  </label>
  <label>
    {words.sound}
    <select bind:value={recipe.sound} data-testid="sound">
      <option value="original">{words.asWritten}</option>
      {#each instrumentIds as id}<option value={id}>{instrumentName(id)}</option>{/each}
    </select>
  </label>
</div>

{#if ownLand}
  <label class="tick"><input type="checkbox" checked={ownLand.chosen} on:change={ownLand.toggle} data-testid="own-land" />{words.ownLand}</label>
{/if}

<div class="actions pinned">
  <button class="main" on:click={onGrow} disabled={recipe.songs.length === 0} data-testid="grow">{words.grow}</button>
</div>
<div class="actions">
  {#if onBack}<button on:click={onBack}>{words.backToIsland}</button>{/if}
  <label class="link">
    {words.openFile}
    <input class="visually-hidden" type="file" accept=".json,application/json" on:change={pickFiles} data-testid="open-island" />
  </label>
</div>
