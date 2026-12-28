<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { t, type StringKey, locale } from "../ui/i18n";
  import { navigate, readRoute, subscribe, type Route } from "./router";
  import Home from "./pages/Home.svelte";
  import Learn from "./pages/Learn.svelte";
  import Composer from "./pages/Composer.svelte";
  import MidiEditor from "./pages/MidiEditor.svelte";
  import MelodyLab from "./pages/MelodyLab.svelte";
  import CorpusBrowser from "./pages/CorpusBrowser.svelte";
  import CloudSync from "./pages/CloudSync.svelte";
  import SceneEditor from "./pages/SceneEditor.svelte";
  import InstrumentsEditor from "./pages/InstrumentsEditor.svelte";
  import ObjectsEditor from "./pages/ObjectsEditor.svelte";
  import IslandMaker from "./pages/IslandMaker.svelte";
  import LegacyEditor from "./pages/LegacyEditor.svelte";

  if (typeof document !== "undefined") document.documentElement.lang = locale;

  let route: Route = readRoute();
  let unsub: (() => void) | null = null;
  /** Where the home page was left, so that coming back finds the same place. */
  let homeScroll = 0;

  onMount(() => {
    unsub = subscribe(open);
  });

  async function open(next: Route) {
    if (next === route) return;
    if (route === "home") homeScroll = window.scrollY;
    route = next;
    await tick();
    window.scrollTo(0, next === "home" ? homeScroll : 0);
  }

  function goHome() {
    homeScroll = 0;
    navigate("home");
  }

  onDestroy(() => unsub?.());

  const PAGES: Record<Route, typeof Home> = {
    home: Home,
    learn: Learn,
    compose: Composer,
    world: Composer,
    midi: MidiEditor,
    melody: MelodyLab,
    corpus: CorpusBrowser,
    cloud: CloudSync,
    scene: SceneEditor,
    instruments: InstrumentsEditor,
    objects: ObjectsEditor,
    music: IslandMaker,
    legacy: LegacyEditor
  };

  const ROUTE_TITLES: Record<Route, StringKey | null> = {
    home: null,
    learn: "studio_learn_title",
    compose: "studio_compose_title",
    world: "studio_world_title",
    midi: "studio_midi_title",
    melody: "studio_melody_title",
    corpus: "studio_corpus_title",
    cloud: "studio_cloud_title",
    scene: "studio_scene_title",
    instruments: "studio_instruments_title",
    objects: "studio_objects_title",
    music: "studio_music_title",
    legacy: "studio_legacy_link"
  };

  $: currentPage = PAGES[route];
  $: pageTitleKey = ROUTE_TITLES[route];
</script>

<main class="studio-shell-v2" class:fullbleed={route === "legacy"} class:open={route === "home"} class:stagewide={["music", "scene", "learn", "compose", "world"].includes(route)}>
  <header class="studio-header">
    <a class="brand" href="#/" on:click|preventDefault={goHome}>
      <span class="logo">●</span>
      {t("studio_title")}
    </a>
    {#if pageTitleKey}<span class="page-name">{t(pageTitleKey)}</span>{/if}
    <div class="header-right">
      <a class="demo-link" href="../">← Museeka</a>
    </div>
  </header>

  <div class="studio-main">
    <svelte:component this={currentPage} />
  </div>
</main>
