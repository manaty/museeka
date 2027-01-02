<script lang="ts">
  import { spelling } from "../../compose/singing/musicxml";
  import type { Entry } from "../../compose/singing/score";
  import { noteDisplay } from "./notes";
  import { tr } from "./interpret";
  export let notes: Entry[];
  export let low: boolean;
  export let start: number;
  export let bar: number;
  export let beat: number;
  export let selected: number;
  export let now: number;
  export let pick: (index: number) => void;
  export let insert: (at: number) => void;
  export let pitch: (n: Entry) => string;
  const names = noteDisplay();
  const steps = (n: number) => Array.from({ length: n }, (_, i) => i);
  $: bottom = low ? 25 : 37;
  $: visible = notes.map((n, i) => ({ n, i })).filter(({ n }) => n.at < start + bar && n.at + n.length > start);
</script>

<div class="staff">
  <div class="lines"></div>
  <div class="clef" aria-hidden="true">{low ? "𝄢" : "𝄞"}</div>
  <div class="music">
    {#each steps(bar) as i}
      {@const free = !visible.some(({ n }) => n.at <= i + start && i + start < n.at + n.length)}
      {#if i % beat === 0}<i style:left={(100 * i) / bar + "%"}></i>{/if}
      {#if free}
        <button
          class="gap"
          aria-label={tr("Ajouter au pas ", "Add at step ") + (i + 1)}
          style:left={(100 * i) / bar + "%"}
          style:width={100 / bar + "%"}
          on:click={() => insert(i + start)}
        >
          +
        </button>
      {/if}
    {/each}
    {#each visible as { n, i }}
      {@const pos = spelling(n.midi, pitch(n).includes("♭"))}
      {@const level = pos.diatonic - bottom}
      {@const octaves = level < -4 ? Math.floor((level + 4) / 7) : level > 13 ? Math.ceil((level - 13) / 7) : 0}
      {@const h = level - octaves * 7}
      {@const dy = 54 - h * 3.5}
      {@const down = h >= 4}
      {@const at = Math.max(start, n.at)}
      {@const w = Math.min(n.at + n.length, start + bar) - at}
      {@const label = ($names ? pitch(n) + " · " : "") + (n.text || "—")}
      <button
        class="tone"
        class:chosen={i === selected}
        class:active={n.at <= now && now < n.at + n.length}
        data-testid="sing-note"
        aria-label={label + " · " + tr("pas ", "step ") + (at - start + 1)}
        title={label}
        style:left={((at - start) * 100) / bar + "%"}
        style:width={(w * 100) / bar + "%"}
        on:click={() => pick(i)}
      >
        <svg viewBox="0 0 36 77" aria-hidden="true">
          {#each steps(Math.floor(Math.min(4, Math.max(0, -h, h - 8)) / 2)) as j}
            {@const y = h < 0 ? 61 + 7 * j : 19 - 7 * j}
            <path d={"M8 " + y + "h20"} />
          {/each}
          {#if pos.alter}<text x="1" y={dy + 4}>{pos.alter > 0 ? "♯" : "♭"}</text>{/if}
          <ellipse
            cx="18"
            cy={dy}
            rx="5.6"
            ry="3.5"
            transform={"rotate(-18 18 " + dy + ")"}
            fill={n.length >= 8 ? "#101b37" : "currentColor"}
          />
          {#if n.length < 16}
            <path d={down ? "M13 " + dy + "v21" : "M23 " + dy + "v-21"} />
            {#each steps(n.length === 1 ? 2 : n.length <= 3 ? 1 : 0) as f}
              <path d={down ? "M13 " + (dy + 21 - 5 * f) + "q7 -3 7 -8" : "M23 " + (dy - 21 + 5 * f) + "q7 3 7 8"} />
            {/each}
          {/if}
          {#if [3, 6, 12].includes(n.length)}<circle cx="28" cy={dy - 2} r="1.3" />{/if}
          {#if n.breath}<text x="29" y="20">’</text>{/if}
        </svg>
        {#if octaves}<span class="octave">
            {Math.abs(octaves) === 1 ? "8" : "15"}{octaves < 0 ? "vb" : "va"}
          </span>{/if}
        {#if $names}<span class="name">{pitch(n)}</span>{/if}
        <b>{n.at < start ? "⌒" : n.text || "–"}</b>
      </button>
    {/each}
    {#if now >= start && now < start + bar}<div
        class="baton"
        style:left={((now - start) * 100) / bar + "%"}
      ></div>{/if}
  </div>
</div>

<style>
  .staff {
    height: 108px;
    position: relative;
    margin-right: 8px;
  }
  .lines {
    position: absolute;
    inset: 26px 0 auto;
    height: 29px;
    background: repeating-linear-gradient(to bottom, #a8bdd950 0 1px, transparent 1px 7px);
    border-right: 1px solid #8393aa;
  }
  .clef {
    position: absolute;
    left: 5px;
    top: 16px;
    font:
      32px/48px "Noto Music",
      "Segoe UI Symbol",
      serif;
    color: #b2c1db;
  }
  .music {
    position: absolute;
    inset: 0 0 0 38px;
  }
  i,
  .baton {
    position: absolute;
    top: 9px;
    bottom: 7px;
    border-left: 1px dashed #91abcd45;
    pointer-events: none;
  }
  .baton {
    border-left: 2px solid #ffdc93;
    box-shadow: 0 0 12px #ffdc93;
  }
  .staff button {
    position: absolute;
    height: 100%;
    border-radius: 7px;
    padding: 0;
    border: none;
    min-width: 0;
    font-size: 13px;
    color: #f9f5ed;
    display: block;
  }
  .staff .gap {
    color: #9baaca58;
    font-size: 18px;
    padding-bottom: 17px;
  }
  .staff .gap:hover {
    color: #ffdc93;
  }
  .staff .chosen {
    background: #ffda851c;
    box-shadow: inset 0 0 0 1px #ffda8580;
    color: var(--ember);
  }
  .staff .active {
    color: #95f1de;
    background: #95f1de24;
  }
  .staff svg {
    position: absolute;
    left: 0;
    top: 0;
    display: block;
    width: 36px;
    height: 77px;
    fill: currentColor;
    stroke: currentColor;
    stroke-width: 1.35;
    overflow: visible;
  }
  .staff svg text {
    font-size: 14px;
    stroke: none;
  }
  .staff path {
    fill: none;
  }
  b,
  .name {
    position: absolute;
    left: 0;
    right: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding-left: 4px;
  }
  b {
    bottom: 4px;
    font-size: 14px;
    font-weight: 500;
  }
  .octave {
    position: absolute;
    right: 2px;
    top: 1px;
    font-size: 10px;
  }
  .name {
    bottom: 22px;
    color: #a7bfdf;
    font-size: 11px;
  }
</style>
