import type { IslandScene, MusicScore } from "../core/types";
import { parseIslandScene } from "../data/schema";
import { extractMelodyCandidates, type MelodyExtractionCandidate } from "../melody/extraction/extractor";

const STORAGE_KEY = "museeka.studio.scene.v1";
const MIDI_KEY = "museeka.studio.midiCatalog.v1";

export type StoredMidi = {
  id: string;
  fileName: string;
  importedAt: number;
  score: MusicScore;
  melodyCandidates?: MelodyExtractionCandidate[];
  /** When true, the MIDI is part of the default catalogue shipped with the
   * app (loaded from /data/midi/*). Such items can't be deleted by the user. */
  builtin?: boolean;
  /** Path id the player knows the piece by, for its title and composer. */
  track?: string;
  /** When true, the song was composed in the Studio and lives there: see `src/studio/compose/pieces.ts`. */
  composed?: boolean;
};

/** Default MIDIs shipped in public/data/midi/. Available everywhere as
 * builtin items merged with localStorage entries. */
export const BUILTIN_MIDIS: Array<{ id: string; fileName: string; displayName: string; track: string }> = [
  { id: "builtin_ode_to_joy",    fileName: "01-ode-to-joy.mid",      displayName: "Ode to Joy",             track: "path-ode-to-joy" },
  { id: "builtin_pachelbel",     fileName: "02-pachelbel-canon.mid", displayName: "Canon in D",             track: "path-pachelbel-canon" },
  { id: "builtin_frere_jacques", fileName: "03-frere-jacques.mid",   displayName: "Frère Jacques",          track: "path-frere-jacques" },
  { id: "builtin_bach_prelude",  fileName: "04-bach-prelude-c.mid",  displayName: "Prelude in C (BWV 846)", track: "path-bach-prelude-c" },
  { id: "builtin_greensleeves",  fileName: "05-greensleeves.mid",    displayName: "Greensleeves",           track: "path-greensleeves" }
];

export function listMidis(): StoredMidi[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage?.getItem(MIDI_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as StoredMidi[];
    if (!Array.isArray(parsed)) return [];
    // Auto-migrate legacy entries that still contain raw tracks: extract the
    // compact melody candidates first, then strip the bulky tracks field.
    let needsRewrite = false;
    const compact = parsed.map((m) => {
      if (m.score && (m.score as { tracks?: unknown }).tracks) {
        needsRewrite = true;
        const melodyCandidates = m.melodyCandidates?.length
          ? m.melodyCandidates
          : extractMelodyCandidates(m.score, m.id);
        return { ...m, melodyCandidates, score: trimScoreForStorage(m.score) };
      }
      return m;
    });
    if (needsRewrite) {
      try {
        window.localStorage?.setItem(MIDI_KEY, JSON.stringify(compact));
      } catch {
        // best-effort migration; ignore if even the slimmed version overflows
      }
    }
    return compact;
  } catch {
    return [];
  }
}

/**
 * Strip the redundant raw `tracks` field before persisting. The Melody Lab
 * stores compact extraction candidates separately, so detailed note attacks
 * needed for melody research survive without retaining every raw track field.
 */
function trimScoreForStorage(score: MusicScore): MusicScore {
  const { tracks: _tracks, ...rest } = score;
  return rest as MusicScore;
}

/** Thrown when a song does not fit. It stays in the library all the same, until the page is closed. */
export class MidiStorageQuotaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MidiStorageQuotaError";
  }
}

const unsavedMidis: StoredMidi[] = [];

export function saveMidi(entry: StoredMidi): void {
  if (typeof window === "undefined") return;
  const slim: StoredMidi = { ...entry, score: trimScoreForStorage(entry.score) };
  const items = listMidis().filter((m) => m.id !== slim.id);
  items.push(slim);
  try {
    window.localStorage?.setItem(MIDI_KEY, JSON.stringify(items));
  } catch (err) {
    if (err instanceof DOMException && (err.name === "QuotaExceededError" || err.code === 22)) {
      unsavedMidis.push(entry);
      throw new MidiStorageQuotaError(`No room left in this browser for ${entry.fileName}.`);
    }
    throw err;
  }
}

export function deleteMidi(id: string): void {
  if (typeof window === "undefined") return;
  const unsaved = unsavedMidis.findIndex((m) => m.id === id);
  if (unsaved >= 0) return void unsavedMidis.splice(unsaved, 1);
  const items = listMidis().filter((m) => m.id !== id);
  window.localStorage?.setItem(MIDI_KEY, JSON.stringify(items));
}

export function getMidi(id: string): StoredMidi | undefined {
  return [...listMidis(), ...unsavedMidis].find((m) => m.id === id);
}

export function makeMidiId(): string {
  return `midi_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

// In-memory cache so we don't refetch the builtin MIDIs every time the
// MIDI / Music editor mounts.
let builtinCache: StoredMidi[] | null = null;
let builtinPromise: Promise<StoredMidi[]> | null = null;

export async function fetchBuiltinMidis(): Promise<StoredMidi[]> {
  if (builtinCache) return builtinCache;
  if (builtinPromise) return builtinPromise;
  const base = (import.meta as ImportMeta & { env: { BASE_URL: string } }).env.BASE_URL;
  const { parseMidiArrayBuffer } = await import("../music/midi");
  builtinPromise = Promise.all(
    BUILTIN_MIDIS.map(async (entry) => {
      const response = await fetch(`${base}data/midi/${entry.fileName}`);
      if (!response.ok) throw new Error(`Cannot load ${entry.fileName}: ${response.status}`);
      const buffer = await response.arrayBuffer();
      const score = parseMidiArrayBuffer(buffer, entry.displayName);
      return {
        id: entry.id,
        fileName: entry.fileName,
        importedAt: 0,
        score,
        melodyCandidates: extractMelodyCandidates(score, entry.id),
        builtin: true,
        track: entry.track
      } satisfies StoredMidi;
    })
  ).then((items) => {
    builtinCache = items;
    return items;
  });
  return builtinPromise;
}

/** Merge built-in MIDIs (first) with user-imported MIDIs from localStorage and pieces composed in the Studio. */
export async function listAllMidis(): Promise<StoredMidi[]> {
  const [builtins, { composedSongs }] = await Promise.all([fetchBuiltinMidis(), import("./compose/songs")]);
  return [...builtins, ...composedSongs(), ...listMidis(), ...unsavedMidis];
}

/** Lookup a MIDI by id, searching both built-in cache and localStorage. */
export async function findMidi(id: string): Promise<StoredMidi | undefined> {
  const builtins = await fetchBuiltinMidis();
  return builtins.find((m) => m.id === id) ?? getMidi(id);
}

export function saveStudioScene(scene: IslandScene) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(scene));
}

export function loadStudioScene(): IslandScene | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }

  return parseIslandScene(JSON.parse(raw));
}

export function clearStudioScene() {
  localStorage.removeItem(STORAGE_KEY);
}

export function downloadJson(filename: string, data: unknown) {
  downloadText(filename, `${JSON.stringify(data, null, 2)}\n`);
}

export function downloadText(filename: string, json: string) {
  download(filename, new Blob([json], { type: "application/json" }));
}

export function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  // A large file is still being read when the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
