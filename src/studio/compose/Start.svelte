<script lang="ts">
  import { readPiece, WORLDS, type Piece } from "../../compose/piece";
  import { SCENES, startPiece } from "../../compose/scenes";
  import { HOMES, moveTo } from "../../compose/worlds";
  import { formatTime } from "../../ui/tracks";
  import { secondsOf } from "../../compose/perform";
  import Postcard from "../world/Postcard.svelte";
  import { forgetPiece, listPieces, welcome } from "./pieces";
  import Rosette from "./Rosette.svelte";
  import { words } from "./words";

  export let notice = "";
  /** Pieces are landscapes rather than flowers. */
  export let land = false;
  export let onStart: (piece: Piece) => void;
  export let onPiece: (id: string) => void;

  const texts = words.start;
  $: portrait = land ? Postcard : Rosette;
  $: places = land
    ? WORLDS.map((id) => ({ id, name: words.land.worlds[id][0], about: words.land.worlds[id][1], piece: startPiece(HOMES[id], words.land.worlds[id][0]) }))
    : SCENES.map((id) => ({ id, name: words.scenes[id][0], about: words.scenes[id][1], piece: startPiece(id, id === "blank" ? "" : words.scenes[id][0]) }));

  let mine = listPieces();
  /** The piece about to go, until its owner confirms. */
  let leaving = "";

  function remove(id: string) {
    forgetPiece(id);
    mine = listPieces();
    leaving = "";
  }

  async function openFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const piece = await file
      .text()
      .then((text) => readPiece(JSON.parse(text)))
      .catch(() => null);
    if (!piece) return void (notice = words.notices.file(file.name));
    const guest = welcome(piece);
    if (guest) onPiece(guest.id);
    else notice = words.notices.room;
  }
</script>

<div class="kit beginnings" class:lands={land} data-testid="composer-start">
  {#if notice}<p class="notice" role="alert">{notice}</p>{/if}

  {#if mine.length > 0}
    <section>
      <h2>{land ? words.land.mine : texts.mine}</h2>
      <ul class="mine">
        {#each mine as piece (piece.id)}
          {@const name = piece.name || texts.untitled}
          <li>
            <button class="piece" on:click={() => onPiece(piece.id)} data-testid="my-piece">
              <svelte:component this={portrait} {piece} />
              <strong>{name}</strong>
              <time>{formatTime(secondsOf(piece))}</time>
            </button>
            {#if leaving === piece.id}
              <div class="leaving" role="alertdialog" aria-label={texts.confirm}>
                <p>{texts.confirm}</p>
                <button on:click={() => remove(piece.id)}>{texts.yes}</button>
                <button on:click={() => (leaving = "")}>{texts.no}</button>
              </div>
            {:else}
              <button class="round" on:click={() => (leaving = piece.id)} aria-label={texts.remove(name)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <section>
    <h1>{land ? words.land.gallery : texts.title}</h1>
    <p class="aside">{land ? words.land.galleryHint : texts.hint}</p>
    <ul class="places">
      {#each places as { id, name, about, piece } (id)}
        <li>
          <button class="place" on:click={() => onStart(piece)} data-testid={`scene-${id}`}>
            <svelte:component this={portrait} {piece} />
            <strong>{name}</strong>
            <small>{about}</small>
          </button>
          {#if land && piece.world}
            {@const { world } = piece}
            <button class="link" on:click={() => onStart(moveTo(startPiece("blank", ""), world))} data-testid={`blank-${id}`}>{words.land.blank}</button>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  <label class="link">
    <input class="visually-hidden" type="file" accept=".json,application/json" on:change={openFile} data-testid="open-piece" />{texts.file}
  </label>
</div>
