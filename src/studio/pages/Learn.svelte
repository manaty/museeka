<script lang="ts">
  import { LESSONS, type LessonId } from "../../compose/lessons";
  import Lesson from "../learn/Lesson.svelte";
  import Path from "../learn/Path.svelte";
  import { readRoute, readSubject } from "../router";

  /** The address names the lesson being taken. Without one, the page shows the way through all of them. */
  const lessonHere = (): LessonId | null => LESSONS.find((id) => id === readSubject()) ?? null;
  let open = lessonHere();

  function openAddress() {
    if (readRoute() === "learn") open = lessonHere();
  }
</script>

<svelte:window on:hashchange={openAddress} />

{#if open}
  {#key open}<Lesson id={open} />{/key}
{:else}
  <Path />
{/if}
