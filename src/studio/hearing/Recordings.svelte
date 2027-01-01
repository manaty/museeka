<script lang="ts">
  import { tick } from "svelte";
  import type { StoredMidi } from "../storage";
  import Listening from "./Listening.svelte";
  import type { Tape } from "./tape";

  /** Songs waiting to be heard, the first one first: files, or tapes that are still being recorded. */
  export let songs: Array<File | Tape>;
  export let onKeep: (midi: StoredMidi) => void;

  /** What had the focus before the first one. */
  let opener: Element | null = null;
  $: if (songs.length > 0) opener ??= document.activeElement;

  async function next() {
    songs = songs.slice(1);
    if (songs.length > 0) return;
    await tick();
    if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    opener = null;
  }
</script>

{#each songs.slice(0, 1) as song (song)}
  <Listening
    {song}
    onKeep={(midi) => {
      void next();
      onKeep(midi);
    }}
    onClose={next}
  />
{/each}
