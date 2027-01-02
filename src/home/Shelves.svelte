<script lang="ts">
  import type { Route } from "../studio/router";
  import { t, type StringKey } from "../ui/i18n";

  /** The tools behind the doors, and those of the curious. */
  type Tool = { route: Route; title: StringKey; about: StringKey };
  const SHELVES: Array<{ title: StringKey; tools: Tool[] }> = [
    {
      title: "studio_prepare",
      tools: [
        { route: "music", title: "studio_music_title", about: "studio_music_desc" },
        { route: "scene", title: "studio_scene_title", about: "studio_scene_desc" },
        { route: "objects", title: "studio_objects_title", about: "studio_objects_desc" },
        { route: "sounds", title: "studio_sounds_title", about: "studio_sounds_desc" },
        { route: "instruments", title: "studio_instruments_title", about: "studio_instruments_desc" }
      ]
    },
    {
      title: "studio_study",
      tools: [
        { route: "melody", title: "studio_melody_title", about: "studio_melody_desc" },
        { route: "corpus", title: "studio_corpus_title", about: "studio_corpus_desc" },
        { route: "cloud", title: "studio_cloud_title", about: "studio_cloud_desc" },
        { route: "legacy", title: "studio_legacy_title", about: "studio_legacy_desc" }
      ]
    }
  ];
</script>

<div class="shelves">
  {#each SHELVES as { title, tools }}
    <section>
      <h2>{t(title)}</h2>
      <ul>
        {#each tools as { route, title, about }}
          <li>
            <a href={`${import.meta.env.BASE_URL}studio/#/${route}`} data-testid={`tool-${route}`}><strong>{t(title)}</strong> {t(about)}</a>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
<footer>
  <img src={`${import.meta.env.BASE_URL}images/manaty_games.png`} alt="Manaty Games" width="72" height="72" loading="lazy" />
  <a href="https://github.com/manaty/museeka">{t("github")}</a>
</footer>
