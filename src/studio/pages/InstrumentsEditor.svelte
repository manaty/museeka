<script lang="ts">
  import { onDestroy } from "svelte";
  import type { InstrumentId } from "../../core/types";
  import { usualLook } from "../../generation/stones";
  import { t } from "../../ui/i18n";
  import { instrumentIds, instrumentName } from "../../ui/names";
  import { createListener, sampleOf } from "../instruments/listen";
  import { words } from "../instruments/words";
  import "../kit.css";
  import "../instruments/instruments.css";

  const listener = createListener();
  let sounding: InstrumentId | null = null;
  let loading: InstrumentId | null = null;
  let notice = "";
  let quiet: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => {
    clearTimeout(quiet);
    listener.dispose();
  });

  async function listen(id: InstrumentId) {
    notice = "";
    loading = id;
    try {
      await listener.play(sampleOf(id));
      clearTimeout(quiet);
      sounding = id;
      quiet = setTimeout(() => (sounding = null), 1600);
    } catch (caught) {
      console.error(caught);
      notice = words.failed;
    }
    if (loading === id) loading = null;
  }
</script>

<section class="kit voices">
  <header>
    <h1>{t("studio_instruments_title")}</h1>
    <p>{words.listenHint}</p>
    <a class="link" href="#/sounds">{t("studio_sounds_title")} →</a>
  </header>
  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

  <ul class="instruments">
    {#each instrumentIds as id (id)}
      <li>
        <button style={`--voice: ${usualLook(id).color}`} class:sounding={sounding === id} class:loading={loading === id} on:click={() => listen(id)} data-testid={`listen-${id}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8v14.4L19.5 12Z" /></svg>
          <span><strong>{instrumentName(id)}</strong>{words.voices[id]}</span>
        </button>
      </li>
    {/each}
  </ul>
</section>
