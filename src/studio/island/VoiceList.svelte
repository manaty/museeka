<script context="module" lang="ts">
  import type { Voice } from "../../core/voices";
  import { createPortraits } from "../../graphics/portraits";

  /** Drawn once each, however often the list comes and goes. */
  const portraits = new Map<string, string>();
  const lookOf = ({ model, color }: Voice) => `${model} ${color}`;

  function portraitsOf(voices: Voice[]): string[] {
    const missing = voices.filter((voice) => !portraits.has(lookOf(voice)));
    if (missing.length > 0) {
      const studio = createPortraits();
      for (const voice of missing) portraits.set(lookOf(voice), studio.draw(voice.model, voice.color));
      studio.dispose();
    }
    return voices.map((voice) => portraits.get(lookOf(voice))!);
  }
</script>

<script lang="ts">
  import { lightOf } from "../../graphics/palette";
  import { instrumentName, shapeName } from "../../ui/names";
  import { words } from "./words";

  export let voices: Voice[];

  $: pictures = portraitsOf(voices);
</script>

<p class="aside">{words.voices(voices.length)}</p>
<ul class="flock" data-testid="voices">
  {#each voices as { instrument, model, color }, index (instrument)}
    <li style={`--voice: #${lightOf(color).getHexString()}`}>
      <img src={pictures[index]} alt={shapeName(model)} width="52" height="52" />
      {instrumentName(instrument)}
    </li>
  {/each}
</ul>
