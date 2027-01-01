<script lang="ts">
  import { tick } from "svelte";
  import type { StoredMidi } from "../storage";
  import Listening from "./Listening.svelte";

  /** Recordings waiting to be heard, the first one first. */
  export let files: File[];
  export let onKeep: (midi: StoredMidi) => void;

  /** What had the focus before the first one. */
  let opener: Element | null = null;
  $: if (files.length > 0) opener ??= document.activeElement;

  async function next() {
    files = files.slice(1);
    if (files.length > 0) return;
    await tick();
    if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    opener = null;
  }
</script>

{#each files.slice(0, 1) as file (file)}
  <Listening
    {file}
    onKeep={(midi) => {
      void next();
      onKeep(midi);
    }}
    onClose={next}
  />
{/each}
