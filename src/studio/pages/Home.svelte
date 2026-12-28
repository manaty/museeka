<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { startPiece } from "../../compose/scenes";
  import { MuseekaRenderer } from "../../graphics/MuseekaRenderer";
  import { t, type StringKey } from "../../ui/i18n";
  import { trackInfo } from "../../ui/tracks";
  import "../compose/compose.css";
  import { listPieces } from "../compose/pieces";
  import Rosette from "../compose/Rosette.svelte";
  import { loadCreation } from "../island/files";
  import "../kit.css";
  import "../home.css";
  import { loadLand, terrainOf, USUAL_LAND } from "../land/land";
  import Phrase from "../learn/Phrase.svelte";
  import Postcard from "../world/Postcard.svelte";
  import "../world/world.css";
  import { navigate, type Route } from "../router";
  import { AT_REST, bareIsland } from "../stage";

  type Tool = { route: Route; title: StringKey; about: StringKey };

  const SHELVES: Array<{ title: StringKey; tools: Tool[] }> = [
    {
      title: "studio_prepare",
      tools: [
        { route: "scene", title: "studio_scene_title", about: "studio_scene_desc" },
        { route: "midi", title: "studio_midi_title", about: "studio_midi_desc" },
        { route: "instruments", title: "studio_instruments_title", about: "studio_instruments_desc" },
        { route: "objects", title: "studio_objects_title", about: "studio_objects_desc" }
      ]
    },
    {
      title: "studio_study",
      tools: [
        { route: "melody", title: "studio_melody_title", about: "studio_melody_desc" },
        { route: "corpus", title: "studio_corpus_title", about: "studio_corpus_desc" },
        { route: "cloud", title: "studio_cloud_title", about: "studio_cloud_desc" }
      ]
    }
  ];

  const mine = loadCreation()?.scene ?? null;
  const songs = mine?.paths.map((path) => trackInfo(path).title).join(", ") ?? "";

  /** What the composer's door shows: the last piece written here, or one to give the idea. */
  const piece = listPieces()[0] ?? startPiece("stars", "");

  let stage: HTMLDivElement;
  let renderer: MuseekaRenderer | null = null;
  let frame = 0;

  onMount(() => {
    try {
      const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      renderer = new MuseekaRenderer(stage, mine ?? bareIsland(terrainOf(loadLand() ?? USUAL_LAND)), { cinematic: true, reducedMotion });
      renderer.setShot("intro");
      frame = requestAnimationFrame(loop);
    } catch (caught) {
      console.error(caught); // the page works just as well without its view
    }
  });

  onDestroy(() => {
    cancelAnimationFrame(frame);
    renderer?.dispose();
  });

  function loop() {
    frame = requestAnimationFrame(loop);
    if (stage.getBoundingClientRect().bottom > 0) renderer?.render(AT_REST);
  }
</script>

<div class="kit home">
  <header>
    <div class="view" bind:this={stage} aria-hidden="true"></div>
    <div class="invitation">
      <h1>{t("studio_title")}</h1>
      <p>{mine ? t("studio_yours").replace("{songs}", songs) : t("studio_subtitle")}</p>
      <div>
        <button class="main" on:click={() => navigate("music")} data-testid="open-island-maker">{t(mine ? "studio_open_island" : "studio_first_island")}</button>
        {#if mine}<a href="../?island=mine">{t("studio_watch")}</a>{/if}
      </div>
    </div>
  </header>

  <ul class="doors">
    <li>
      <a href="#/learn" data-testid="studio-card-learn">
        <Phrase />
        <strong>{t("studio_learn_title")}</strong>
        <span>{t("studio_learn_desc")}</span>
      </a>
    </li>
    <li>
      <a href="#/compose" data-testid="studio-card-compose">
        <Rosette {piece} />
        <strong>{t("studio_compose_title")}</strong>
        <span>{t("studio_compose_desc")}</span>
      </a>
    </li>
    <li>
      <a href="#/world" data-testid="studio-card-world">
        <Postcard piece={listPieces()[0] ?? startPiece("ocean", "")} />
        <strong>{t("studio_world_title")}</strong>
        <span>{t("studio_world_desc")}</span>
      </a>
    </li>
  </ul>

  {#each SHELVES as { title, tools }}
    <section>
      <h2>{t(title)}</h2>
      <ul>
        {#each tools as { route, title, about }}
          <li>
            <a href={`#/${route}`} data-testid={`studio-card-${route}`}>
              <strong>{t(title)}</strong>
              <span>{t(about)}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" /></svg>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/each}

  <a class="classic" href="#/legacy">{t("studio_legacy_link")}</a>
</div>
