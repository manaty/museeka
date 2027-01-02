<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { t, type StringKey, locale } from "../ui/i18n";
  import { readRoute, subscribe, type Route } from "./router";
  import Learn from "./pages/Learn.svelte";
  import Composer from "./pages/Composer.svelte";
  import MidiEditor from "./pages/MidiEditor.svelte";
  import MelodyLab from "./pages/MelodyLab.svelte";
  import CorpusBrowser from "./pages/CorpusBrowser.svelte";
  import CloudSync from "./pages/CloudSync.svelte";
  import SceneEditor from "./pages/SceneEditor.svelte";
  import SoundWorkshop from "./pages/SoundWorkshop.svelte";
  import InstrumentsEditor from "./pages/InstrumentsEditor.svelte";
  import ObjectsEditor from "./pages/ObjectsEditor.svelte";
  import IslandMaker from "./pages/IslandMaker.svelte";
  import LegacyEditor from "./pages/LegacyEditor.svelte";

  if (typeof document !== "undefined") document.documentElement.lang = locale;

  /** The page that presents every tool. */
  const HOME = import.meta.env.BASE_URL;

  let route = readRoute();
  let unsub: (() => void) | null = null;

  onMount(() => {
    unsub = subscribe(open);
  });

  async function open(next: Route | null) {
    if (next === route) return;
    route = next;
    await tick();
    window.scrollTo(0, 0);
  }

  onDestroy(() => unsub?.());

  const PAGES: Record<Route, typeof Learn> = {
    learn: Learn,
    compose: Composer,
    world: Composer,
    midi: MidiEditor,
    melody: MelodyLab,
    corpus: CorpusBrowser,
    cloud: CloudSync,
    scene: SceneEditor,
    sounds: SoundWorkshop,
    instruments: InstrumentsEditor,
    objects: ObjectsEditor,
    music: IslandMaker,
    legacy: LegacyEditor
  };

  const TITLES: Record<Route, StringKey> = {
    learn: "studio_learn_title",
    compose: "studio_compose_title",
    world: "studio_world_title",
    midi: "studio_midi_title",
    melody: "studio_melody_title",
    corpus: "studio_corpus_title",
    cloud: "studio_cloud_title",
    scene: "studio_scene_title",
    sounds: "studio_sounds_title",
    instruments: "studio_instruments_title",
    objects: "studio_objects_title",
    music: "studio_music_title",
    legacy: "studio_legacy_title"
  };

  // No page is asked for: all of them are presented there.
  $: if (!route) window.location.replace(HOME);
</script>

<svelte:head>
  <title>{route ? `${t(TITLES[route])}, Museeka` : "Museeka"}</title>
</svelte:head>

{#if route}
  <main class="studio-shell-v2" class:fullbleed={route === "legacy"} class:stagewide={["music", "scene", "learn", "compose", "world"].includes(route)}>
    <header class="studio-header">
      <a class="brand" href={HOME} data-testid="to-home">
        <span class="logo">●</span>
        {t("brand")}
      </a>
      <span class="page-name">{t(TITLES[route])}</span>
    </header>

    <div class="studio-main">
      <svelte:component this={PAGES[route]} />
    </div>
  </main>
{/if}
