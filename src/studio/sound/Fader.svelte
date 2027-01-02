<script lang="ts">
  export let title: string;
  export let value: number;
  export let min = 0;
  export let max = 1;
  export let step = 0.01;
  export let unit = "%";
  $: scale = unit === "%" ? 100 : 1;
  $: precision = unit === "%" ? 0 : 3;
  function commit(input: HTMLInputElement) {
    if (Number.isFinite(input.valueAsNumber)) value = Math.min(max, Math.max(min, input.valueAsNumber / scale));
    input.value = String(+(value * scale).toFixed(precision));
  }
</script>

<div class="fader">
  <span>{title}</span>
  <label class="readout">
    <input
      type="number"
      aria-label={title + " (" + unit + ")"}
      min={min * scale}
      max={max * scale}
      step={step * scale}
      value={+(value * scale).toFixed(precision)}
      on:change={(e) => commit(e.currentTarget)}
      on:keydown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
    {unit}
  </label>
  <input
    aria-label={title}
    type="range"
    {min}
    {max}
    {step}
    bind:value
    style:--played={((value - min) / (max - min)) * 100 + "%"}
  />
</div>

<style>
  .fader {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .fader .readout {
    display: flex;
    gap: 3px;
    align-items: center;
    color: var(--ember);
    font-variant-numeric: tabular-nums;
    font-size: 13px;
  }
  .fader .readout input[type="number"] {
    width: 7ch;
    min-height: 24px;
    appearance: textfield;
    text-align: right;
    color: inherit;
    font-size: inherit;
    padding: 0;
    border: 0;
    border-radius: 3px;
    background: transparent;
  }
  .fader .readout input[type="number"]:focus {
    background: #ffffff18;
  }
  .readout input::-webkit-inner-spin-button {
    appearance: none;
  }
  input[type="range"] {
    grid-column: 1/-1;
    width: 100%;
  }
</style>
