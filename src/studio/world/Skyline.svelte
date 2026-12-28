<script lang="ts">
  import { passages } from "../../compose/perform";
  import { layersOf, type Piece } from "../../compose/piece";
  import { during } from "../../compose/tide";
  import { worldOf } from "../../compose/worlds";
  import { between, smooth } from "../compose/drawing";
  import { words } from "../compose/words";
  import { blend, css } from "./color";
  import { rungOf } from "./hands";
  import { lightIn, tallness } from "./landscape";
  import { rungsOf } from "./score";

  /** The whole land in small: one button for each passage, with its light, its hills and its water. */
  export let piece: Piece;
  /** The passage the eye is on, and the step being heard, or where the music waits. */
  export let passage: number;
  export let at: number;
  export let onPassage: (index: number) => void;

  let map: HTMLElement;
  /** A long piece does not fit: the passage the eye is on stays in the middle. */
  $: center(map?.children[passage]);
  function center(button: Element | undefined) {
    if (button instanceof HTMLElement) map.scrollLeft = button.offsetLeft - (map.clientWidth - button.offsetWidth) / 2;
  }

  $: starts = passages(piece);
  $: layers = layersOf(piece).length;
  $: views = piece.tide.map(({ section, level }, index) => {
    const { mode } = during(piece, index);
    const light = lightIn(worldOf(piece), mode);
    // Hills stand out against the sky: dark ones by day, and by night those the sun reddens.
    const hill = css(blend(light.sun, [0.04, 0.07, 0.19], between((light.day - 0.12) * 6, 0, 1)), 0.75);
    const { chords } = piece.sections[section];
    const last = rungsOf(mode).length - 1;
    const summits = chords.flatMap((chord, bar) => [
      { x: bar * 10, y: 25 },
      { x: bar * 10 + 5, y: 27 - tallness(rungOf(mode, chord) / last) * 20 }
    ]);
    const wide = chords.length * 10;
    return { light, hill, wide, water: 28 - (level / Math.max(1, layers)) * 17, hills: `${smooth([...summits, { x: wide, y: 25 }])}V30H0Z` };
  });
</script>

<nav class="skyline" aria-label={words.land.passages} bind:this={map}>
  {#each views as { light, hill, wide, water, hills }, index}
    <button
      style={`flex-grow: ${wide}; background: linear-gradient(${css(light.top)}, ${css(light.low)})`}
      aria-label={words.land.passage(index + 1, "ABC"[piece.tide[index].section])}
      aria-current={index === passage ? "true" : undefined}
      on:click={() => onPassage(index)}
      data-testid={`go-${index + 1}`}
    >
      <svg viewBox={`0 0 ${wide} 30`} preserveAspectRatio="none" aria-hidden="true">
        <path d={hills} fill={hill} />
        <rect y={water} width={wide} height="30" fill={css(light.sea)} />
      </svg>
      {#if at >= starts[index] && at < starts[index + 1]}<i style={`left: ${((at - starts[index]) / (starts[index + 1] - starts[index])) * 100}%`}></i>{/if}
    </button>
  {/each}
</nav>
