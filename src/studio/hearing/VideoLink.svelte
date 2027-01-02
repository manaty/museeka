<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { canListen, openMicrophone } from "../../compose/ear/microphone";
  import { youtubeLink } from "../../music/youtube";
  import "../kit.css";
  import "./hearing.css";
  import { readLink } from "./link";
  import { hearsPages, HIDDEN, openSmallWindow, sharePage } from "./page";
  import { record } from "./recorder";
  import type { Tape } from "./tape";
  import { words } from "./words";

  /** A tape is about to begin: what the page plays would be on it. */
  export let onAsk = () => {};
  /** A tape has just begun: whoever listens to it takes it from there. */
  export let onTape: (tape: Tape) => void;

  const said = words.video;
  const canShare = hearsPages();
  const canRecord = canListen();
  /** A computer plays the video in a small window, and hears it there or through its speakers. A tablet or a phone goes deaf as soon as another page plays. */
  const withWindow = canShare || !window.matchMedia?.("(pointer: coarse)").matches;

  let link = "";
  let problem = "";
  /** The page of the video, once its link is read. */
  let address: string | null = null;
  /** The window where it will play, as long as it waits. */
  let small: Window | null = null;
  let watch: ReturnType<typeof setInterval> | undefined;
  let dialog: HTMLDialogElement;
  let next: HTMLElement;
  /** The browser is asking which page to share. */
  let busy = false;
  /** Counts the questions: an answer that comes after another one, or after the visitor left, comes too late. */
  let asked = 0;

  onDestroy(close);

  async function start() {
    address = readLink(link);
    problem = address ? "" : said.wrongLink;
    if (!address) return;
    if (withWindow) openWindow();
    await tick();
    dialog.showModal();
    next.focus();
  }

  function openWindow() {
    small = openSmallWindow();
    clearInterval(watch);
    watch = setInterval(() => small?.closed && (small = null), 400);
  }

  /** Someone listens now: the video can start, in sight. Tells how much of this page its window hides. */
  function play(): number {
    if (!small) return 0;
    small.focus(); // the page that opened a window may bring it back in front, as long as the two are tied
    small.opener = null;
    small.location.href = address!;
    small = null;
    return HIDDEN;
  }

  function close() {
    asked++;
    busy = false;
    clearInterval(watch);
    small?.close();
    small = null;
    if (address) dialog?.close(); // the focus goes back to the page
    address = null;
    problem = "";
  }

  /** Asks for a sound and records it, or says why there is none: some reasons have a name. */
  async function listen(ask: () => Promise<{ stream: MediaStream; isSmall: boolean }>, reasons: Record<string, string>) {
    const mine = ++asked;
    busy = ask === sharePage;
    onAsk();
    problem = "";
    try {
      const { stream, isSmall } = await ask();
      if (stream.getAudioTracks().length === 0) {
        for (const track of stream.getTracks()) track.stop();
        if (mine === asked) problem = said.withoutSound;
        return;
      }
      const tape = await record(stream);
      if (mine !== asked) return tape.end();
      // When another page was chosen, the video may already be there: it is left as it is.
      if (address) tape.youtubeUrl = youtubeLink(address);
      if (isSmall) tape.hidden = play();
      close();
      onTape(tape);
    } catch (caught) {
      const reason = reasons[(caught as Error).name];
      if (!reason) console.error(caught);
      if (mine === asked) problem = reason ?? said.notStarted;
    } finally {
      if (mine === asked) busy = false;
    }
  }

  const share = () => busy || listen(sharePage, { NotAllowedError: said.notShared });
  /** It can be asked for again: some browsers let their question go without an answer. */
  const hear = () => listen(async () => ({ stream: await openMicrophone(), isSmall: true }), { NotAllowedError: said.microphoneClosed, NotFoundError: said.noMicrophone });
</script>

{#if canShare || canRecord}
  <form class="from-video" on:submit|preventDefault={start} novalidate>
    <input type="url" bind:value={link} placeholder={said.link} aria-label={said.linkOf} aria-invalid={problem === said.wrongLink} autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" data-testid="video-link" />
    <button data-testid="video-listen">{said.listen}</button>
    {#if canRecord}<button type="button" class="link" on:click={hear} data-testid="video-microphone">{said.orMicrophone}</button>{/if}
    {#if problem && !address}<p class="notice" role="alert">{problem}</p>{/if}
  </form>
{/if}

{#if address}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <dialog class="kit hearing joining" style={`--hidden: ${small ? HIDDEN : 0}px`} bind:this={dialog} aria-labelledby="joining-title" aria-describedby="joining-hint" on:cancel|preventDefault={close} on:keydown|stopPropagation data-testid="video">
    <header>
      <button class="round" on:click={close} aria-label={words.close} data-testid="video-close">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
      </button>
    </header>

    <div>
      <svg class="link-drawn" viewBox="0 0 600 190" aria-hidden="true">
        <g class="screen" class:golden={withWindow}>
          <rect x="24" y="30" width="196" height="136" rx="14" />
          <path d="M24 56h196M38 43h.01M50 43h.01M62 43h.01" />
          <path class="play" d="M106 90v44l38-22z" />
        </g>
        {#if canShare}
          <path class="thread" d="M220 112C290 46 330 178 412 112" />
          {#each [0, 1, 2] as turn}<circle class="note" r="5" style={`--turn: ${turn}`} />{/each}
        {:else}
          {#each [0, 1, 2] as turn}<path class="wave" style={`--turn: ${turn}`} d={`M${256 + 34 * turn} ${92 - 12 * turn}q${14 + 6 * turn} ${20 + 12 * turn} 0 ${40 + 24 * turn}`} />{/each}
        {/if}
        <g class="arch">
          <path d="M412 166v-62a72 72 0 0 1 144 0v62z" />
          {#each [[440, 118, 26], [462, 92, 44], [484, 126, 20], [506, 76, 38], [528, 108, 30]] as [x, y, tall], turn}<rect class="heard" {x} {y} width="9" height={tall} rx="4.5" style={`--turn: ${turn}`} />{/each}
          <path class="ground" d="M398 166h172" />
        </g>
      </svg>

      <h1 id="joining-title">{canShare ? said.join : said.near}</h1>
      <p id="joining-hint">{!withWindow ? said.nearHint : !small ? said.needsWindow : canShare ? said.joinHint : said.aloudHint}</p>
      {#if problem}<p class="notice" role="alert">{problem}</p>{/if}

      {#if withWindow && !small}
        <button class="main" bind:this={next} on:click={openWindow} data-testid="video-open">{said.open}</button>
      {:else if canShare}
        <button class="main" bind:this={next} on:click={share} aria-disabled={busy} data-testid="video-share">{said.share}</button>
      {:else}
        <button class="main" bind:this={next} on:click={hear} data-testid="video-hear">{said.microphone}</button>
      {/if}
      {#if canShare && problem && canRecord}<button class="link" on:click={hear} data-testid="video-hear">{said.orMicrophone}</button>{/if}
      <p class="aside">{canShare ? said.inList : said.better} {said.rights}</p>
    </div>
  </dialog>
{/if}
