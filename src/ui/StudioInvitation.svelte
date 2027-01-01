<script lang="ts">
  import { onDestroy } from "svelte";
  import { t } from "./i18n";
  import type { Invitation } from "./invitations";

  export let invitation: Invitation;
  export let shown: boolean;
  /** Share of its time it still has, from 1 down to 0. */
  export let left: number;
  export let onClose: () => void;
  /** True while someone is busy with it, so that it does not leave under their eyes. */
  export let held = false;

  /** After this long without moving, a mouse was only left lying there. */
  const PATIENCE_MS = 8000;

  let hovered = false;
  let focused = false;
  let patience: ReturnType<typeof setTimeout> | undefined;

  $: held = shown && (hovered || focused);

  onDestroy(() => clearTimeout(patience));

  function hover() {
    hovered = true;
    clearTimeout(patience);
    patience = setTimeout(leave, PATIENCE_MS);
  }

  function leave() {
    hovered = false;
    clearTimeout(patience);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside
  class="invitation"
  class:shown
  inert={!shown}
  aria-labelledby="invitation-title"
  on:pointermove={hover}
  on:pointerleave={leave}
  on:focusin={() => (focused = true)}
  on:focusout={() => (focused = false)}
  data-testid="invitation"
>
  <!-- Not a video: decoding one can crash the graphics process of some browsers, and the island with it. -->
  <picture>
    <source srcset={`${invitation.film}.avif`} type="image/avif" media="(prefers-reduced-motion: no-preference)" />
    <img src={`${invitation.film}.jpg`} alt="" />
  </picture>
  <div class="words">
    <p class="from">{t("invitation_from")}</p>
    <h3 id="invitation-title">{invitation.title}</h3>
    <p class="about">{invitation.text}</p>
    <a href={invitation.href} data-testid="invitation-link">{invitation.action}</a>
  </div>
  <button class="close" on:click={onClose} aria-label={t("close")} data-testid="invitation-close">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
  </button>
  <span class="left" style={`transform: scaleX(${left})`}></span>
</aside>
