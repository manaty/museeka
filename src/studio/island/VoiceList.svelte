<script lang="ts">
  import type { Voice } from "../../core/voices";
  import { lightOf } from "../../graphics/palette";
  import { createPortraits } from "../../graphics/portraits";
  import { instrumentName, shapeName } from "../../ui/names";
  import { words } from "./words";

  export let voices: Voice[];

  let pictures: Record<string, string> = {};
  const lookOf = ({ model, color }: Voice) => `${model} ${color}`;

  $: draw(voices.filter((voice) => !pictures[lookOf(voice)]));

  function draw(missing: Voice[]) {
    if (missing.length === 0) return;
    const portraits = createPortraits();
    const drawn = missing.map((voice) => [lookOf(voice), portraits.draw(voice.model, voice.color)]);
    portraits.dispose();
    pictures = { ...pictures, ...Object.fromEntries(drawn) };
  }
</script>

<p class="aside">{words.voices(voices.length)}</p>
<ul class="voices" data-testid="voices">
  {#each voices as voice (voice.instrument)}
    <li style={`--voice: #${lightOf(voice.color).getHexString()}`}>
      <img src={pictures[lookOf(voice)]} alt={shapeName(voice.model)} width="52" height="52" />
      {instrumentName(voice.instrument)}
    </li>
  {/each}
</ul>
