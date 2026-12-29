<script lang="ts">
  import type { InstrumentId } from "../core/types";
  import type { Voice } from "../core/voices";
  import { t } from "./i18n";
  import { instrumentName } from "./names";

  export let voices: Voice[];
  /** How many times each has sung: its light flares at every new one. */
  export let sung: Partial<Record<InstrumentId, number>>;
</script>

<ul class="voices" aria-label={t("voices_label")} data-testid="voices">
  {#each voices as { instrument, color } (instrument)}
    <li style={`--voice: ${color}`}>{#key sung[instrument]}<i></i>{/key}{instrumentName(instrument)}</li>
  {/each}
</ul>
