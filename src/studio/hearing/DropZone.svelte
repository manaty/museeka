<script lang="ts">
  import "./hearing.css";
  import { words } from "./words";

  /** Whether the page takes files now. Otherwise they are left aside: a browser would open them in its place. */
  export let open: boolean;
  export let onFiles: (files: File[]) => void;

  let over = false;

  const holdsFiles = ({ dataTransfer }: DragEvent) => dataTransfer?.types.includes("Files");

  function dragOver(event: DragEvent) {
    if (!holdsFiles(event)) return;
    event.preventDefault();
    over = open;
  }

  function drop(event: DragEvent) {
    if (!holdsFiles(event)) return;
    event.preventDefault();
    over = false;
    if (open) onFiles([...event.dataTransfer!.files]);
  }
</script>

<svelte:window on:dragover={dragOver} on:dragleave={({ relatedTarget }) => relatedTarget === null && (over = false)} on:drop={drop} />

{#if over}<p class="dropping" aria-hidden="true">{words.dropNow}</p>{/if}
