<script lang="ts">
  import { locale } from "../../ui/i18n";
  import { noteDisplay } from "./notes";

  const visible = noteDisplay();
  export let notes: string[] = [];
</script>

{#if $visible !== undefined}
  <div class="pitch-display" data-testid="pitch-display">
    <button role="switch" aria-checked={$visible} data-testid="pitch-switch" on:click={() => visible.set(!$visible)}>
      <span aria-hidden="true"></span>{locale === "fr" ? "Nom des notes" : "Note names"}
    </button>
    {#if $visible && notes.length}
      <div class="pitches" data-testid="pitch-names">{notes.join(" · ")}</div>
    {/if}
  </div>
{/if}

<style>
  .pitch-display {
    display: flex;
    align-items: center;
    gap: 5px 12px;
    flex-wrap: wrap;
  }
  .pitch-display button {
    display: inline-flex;
    gap: 9px;
    align-items: center;
    min-height: 36px;
    padding: 0 3px;
    border: none;
    color: var(--ink);
    font-size: 14px;
  }
  .pitch-display span {
    display: flex;
    align-items: center;
    border: 1px solid #a3a9bf;
    border-radius: 12px;
    width: 34px;
    height: 19px;
    padding: 2px;
    box-sizing: border-box;
  }
  .pitch-display span::before {
    content: "";
    width: 13px;
    height: 13px;
    border-radius: 50%;
    background: #b0b7cc;
  }
  [aria-checked="true"] span {
    background: #9de2dc;
    border-color: #9de2dc;
  }
  [aria-checked="true"] span::before {
    margin-left: auto;
    background: #102142;
  }
  .pitches {
    flex: 1 1 108px;
    max-width: 100%;
    font-size: 15px;
    font-weight: 600;
    color: var(--ember);
    line-height: 1.45;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
