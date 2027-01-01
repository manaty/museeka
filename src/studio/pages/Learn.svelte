<script lang="ts">
  import { GENRES } from "../../compose/genres";
  import { LESSONS } from "../../compose/lessons";
  import Genre from "../genres/Genre.svelte";
  import Mixer from "../genres/Mixer.svelte";
  import River from "../genres/River.svelte";
  import Lesson from "../learn/Lesson.svelte";
  import Path from "../learn/Path.svelte";
  import { readRoute, readSubject } from "../router";

  /** The address names what is being learned. Without a name, the page shows the way through the lessons. */
  let open = readSubject();
  $: lesson = LESSONS.find((id) => id === open);
  $: genre = GENRES.find((id) => id === open);

  function openAddress() {
    if (readRoute() === "learn") open = readSubject();
  }
</script>

<svelte:window on:hashchange={openAddress} />

{#key open}
  {#if lesson}<Lesson id={lesson} />
  {:else if genre}<Genre id={genre} />
  {:else if open === "genres"}<River />
  {:else if open === "mix"}<Mixer />
  {:else}<Path />{/if}
{/key}
