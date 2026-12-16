<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { InstrumentId } from "../../core/types";
  import { usualLook, type NoteLooks } from "../../generation/stones";
  import { createPortraits } from "../../graphics/portraits";
  import { t } from "../../ui/i18n";
  import { instrumentIds, instrumentName, shapeIds, shapeName } from "../../ui/names";
  import { createListener, sampleOf } from "../instruments/listen";
  import { loadLooks, saveLooks } from "../instruments/looks";
  import { words } from "../instruments/words";
  import "../kit.css";
  import "../instruments/instruments.css";
  import { navigate } from "../router";

  type Look = NonNullable<NoteLooks[InstrumentId]>;

  const listener = createListener();
  let portraits: ReturnType<typeof createPortraits> | null = null;
  let pictures: Partial<Record<InstrumentId, string>> = {};
  let looks = loadLooks();
  let notice = "";

  onMount(() => {
    try {
      portraits = createPortraits();
      for (const id of instrumentIds) draw(id);
    } catch (caught) {
      console.error(caught);
      notice = t("error_webgl");
    }
  });

  onDestroy(() => {
    listener.dispose();
    portraits?.dispose();
  });

  function draw(id: InstrumentId) {
    const { model, color } = looks[id] ?? usualLook(id);
    if (portraits) pictures = { ...pictures, [id]: portraits.draw(model, color) };
  }

  function change(id: InstrumentId, look: Partial<Look> | null) {
    const { [id]: before, ...others } = looks;
    looks = look ? { ...others, [id]: { ...(before ?? usualLook(id)), ...look } } : others;
    saveLooks(looks);
    draw(id);
  }

  const valueOf = (event: Event) => (event.currentTarget as HTMLInputElement | HTMLSelectElement).value;
  const listen = (id: InstrumentId) => listener.play(sampleOf(id)).catch(() => (notice = words.failed));
</script>

<section class="kit voices">
  <header>
    <h1>{t("studio_objects_title")}</h1>
    <p>{words.looksHint}</p>
    <p class="aside">{words.groupsHint}</p>
  </header>
  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

  <ul class="figures">
    {#each instrumentIds as id (id)}
      {@const look = looks[id] ?? usualLook(id)}
      <li data-testid={`look-${id}`}>
        <button class="portrait" on:click={() => listen(id)} aria-label={words.listen(instrumentName(id))}>
          {#if pictures[id]}<img src={pictures[id]} alt={shapeName(look.model)} />{/if}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4L19.5 12Z" /></svg>
        </button>
        <h2>{instrumentName(id)}</h2>
        <div class="options">
          <label>
            {words.shape}
            <select value={look.model} on:change={(event) => change(id, { model: valueOf(event) as Look["model"] })}>
              {#each shapeIds as shape}<option value={shape}>{shapeName(shape)}</option>{/each}
            </select>
          </label>
          <label>
            {words.color}
            <input type="color" value={look.color} on:input={(event) => change(id, { color: valueOf(event) })} />
          </label>
        </div>
        {#if looks[id]}<button class="link" on:click={() => change(id, null)}>{words.usual}</button>{/if}
      </li>
    {/each}
  </ul>

  <button class="main" on:click={() => navigate("music")}>{words.toIsland}</button>
</section>
