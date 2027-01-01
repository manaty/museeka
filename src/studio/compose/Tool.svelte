<script lang="ts">
  import type { Gesture } from "../../compose/advice";
  import type { CueId } from "../../compose/game";
  import type { Piece } from "../../compose/piece";
  import Comets from "./Comets.svelte";
  import Round from "./Round.svelte";
  import SeaChart from "./SeaChart.svelte";
  import Sky from "./Sky.svelte";
  import Stars from "./Stars.svelte";
  import Tide from "./Tide.svelte";
  import Wheel from "./Wheel.svelte";
  import type { Instrument } from "./listening";
  import type { Edit, Taste } from "./tool";

  /** The drawing of one gesture, which fills the stage, and its controls beside it. The page speaks above and below them. */
  export let gesture: Gesture;
  export let piece: Piece;
  /** The section being written. */
  export let section: number;
  /** The step being heard, null in silence. */
  export let at: number | null;
  export let edit: Edit;
  export let taste: Taste;
  /** Listens from a step of the piece. */
  export let seek: (step: number) => void;
  /** The appearance of the theme being written apart from the others. */
  export let cell: number | null = null;
  export let onCell: (cell: number | null) => void = () => {};
  /** Layers heard when a game chooses them, null when the tide does. */
  export let intensity: number | null = null;
  export let onIntensity: (level: number | null) => void = () => {};
  /** The signal being heard, and how to hear one. */
  export let cue: CueId | null = null;
  export let onCue: (id: CueId) => void = () => {};
  /** Silences the music, for the time of listening to someone. */
  export let quiet: () => void = () => {};
  /** Only the drawing, without the controls that repeat it. */
  export let bare = false;
  /** Not even those a lesson needs. */
  export let alone = false;
  /** The music is there to be heard, not changed. */
  export let locked = false;
  /** The land is the drawing: only the controls show. */
  export let landed = false;
  /** What was last touched: a chord, a note, a star or a passage. */
  export let chosen = 0;
  /** The instruments of the wheel that rest, so that the others are heard better. */
  export let resting: Instrument[] = [];
</script>

{#if gesture === "light"}
  <Sky {piece} {section} {at} {edit} {taste} {bare} {landed}><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Sky>
{:else if gesture === "journey"}
  <SeaChart {piece} {section} {at} {edit} {taste} {bare} {alone} {landed} bind:stop={chosen}><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></SeaChart>
{:else if gesture === "theme"}
  <Comets {piece} {section} {at} {edit} {taste} {cell} {onCell} {quiet} {bare} {landed} bind:chosen><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Comets>
{:else if gesture === "stars"}
  <Stars {piece} {section} {at} {edit} {taste} {onCell} {bare} {alone} {locked} {landed} bind:chosen><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Stars>
{:else if gesture === "wheel"}
  <Wheel {piece} {section} {at} {edit} {taste} {bare} {locked} bind:resting><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Wheel>
{:else if gesture === "tide"}
  <Tide {piece} {at} {edit} {taste} {seek} {bare} {landed} bind:chosen><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Tide>
{:else}
  <Round {piece} {at} {edit} {seek} {intensity} {onIntensity} {cue} {onCue} {bare} {landed}><slot name="top" slot="top" /><slot name="bottom" slot="bottom" /></Round>
{/if}
