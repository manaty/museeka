<script lang="ts">
  import type { Piece } from "../../compose/piece";
  import type { Swing } from "../../compose/rhythm";
  import type { Edit } from "./tool";
  import { words } from "./words";

  /** How much the notes lean on each other, two by two. */
  export let piece: Piece;
  export let edit: Edit;

  const texts = words.wheel;
  /** The notes that can go by pairs. */
  $: pairs = (piece.meter === "6/8" ? [1] : [2, 1]) as Array<Swing["size"]>;
</script>

<fieldset class="field">
  <legend>{texts.swing}</legend>
  <div class="segments">
    <label><input class="visually-hidden" type="radio" name="swing" checked={!piece.swing} on:change={() => edit({ ...piece, swing: undefined })} />{texts.straight}</label>
    {#each pairs as size}
      <label><input class="visually-hidden" type="radio" name="swing" checked={piece.swing !== undefined && (piece.meter === "6/8" || piece.swing.size === size)} on:change={() => edit({ ...piece, swing: { size, late: piece.swing?.late ?? 0.8 } })} data-testid={`swing-${size}`} />{texts.pairs[size]}</label>
    {/each}
  </div>
  {#if piece.swing}
    {@const { size, late } = piece.swing}
    <input type="range" min="0.05" max="1" step="0.05" value={late} style={`--played: ${late * 100}%`} aria-label={texts.late} aria-valuetext={`${Math.round(late * 100)} %`} on:input={(event) => edit({ ...piece, swing: { size, late: Number(event.currentTarget.value) } }, event.currentTarget)} data-testid="late" />
  {/if}
  <p class="aside">{texts.swingHint}</p>
</fieldset>
