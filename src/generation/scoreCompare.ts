import type { InstrumentId, MusicScore, RenderAnalysis } from "../core/types";
import type { ProducedNote } from "./scoreSimulator";
import { noteNameToMidi } from "../music/notes";
import { phraseNotes } from "../music/phrase";

/** Further from its written time than this, a note is wrong rather than loose. */
const TIME_TOLERANCE = 0.12;
const PITCH_TOLERANCE_SEMITONES = 0;
const PITCH_MISMATCH_PENALTY = 100;
/** Outweighs any difference in time: a note goes to its own instrument first. */
const OTHER_INSTRUMENT_PENALTY = 1;
const INF_COST = 1e9;

export type ExpectedNote = {
  id: string;
  time: number;
  midi: number;
  instrument: InstrumentId;
  kind: "note" | "phrase" | "chord" | "drone" | "percussion";
  sourceEventId: string;
};

export type NoteMatch = {
  expected: ExpectedNote;
  produced: ProducedNote;
  midiDelta: number;
  timeDelta: number;
  status: "matched" | "wrong-pitch" | "wrong-time" | "ok";
};

export function buildExpectedNotes(score: MusicScore): ExpectedNote[] {
  const expected: ExpectedNote[] = [];

  for (const event of score.events) {
    if (event.kind === "note") {
      expected.push({
        id: `exp_${event.id}`,
        time: event.time,
        midi: noteNameToMidi(event.notes[0]),
        instrument: event.instrument,
        kind: "note",
        sourceEventId: event.id
      });
      continue;
    }

    if (event.kind === "phrase") {
      phraseNotes(event).forEach((note, index) => {
        expected.push({
          id: `exp_${event.id}_${index}`,
          time: event.time + note.dt,
          midi: noteNameToMidi(note.note),
          instrument: note.instrument ?? event.instrument,
          kind: "phrase",
          sourceEventId: event.id
        });
      });
      continue;
    }

    if (event.kind === "chord") {
      event.notes.forEach((noteName, index) => {
        expected.push({
          id: `exp_${event.id}_${index}`,
          time: event.time,
          midi: noteNameToMidi(noteName),
          instrument: event.instrument,
          kind: "chord",
          sourceEventId: event.id
        });
      });
      continue;
    }

    if (event.kind === "drone") {
      event.notes.forEach((noteName, index) => {
        expected.push({
          id: `exp_${event.id}_${index}`,
          time: event.time,
          midi: noteNameToMidi(noteName),
          instrument: event.instrument,
          kind: "drone",
          sourceEventId: event.id
        });
      });
      continue;
    }

    if (event.kind === "percussion") {
      expected.push({
        id: `exp_${event.id}`,
        time: event.time,
        midi: 0,
        instrument: event.instrument,
        kind: "percussion",
        sourceEventId: event.id
      });
    }
  }

  expected.sort((a, b) => a.time - b.time || a.midi - b.midi);
  return expected;
}

/** The ear does not care which kind of object a note came from; drums have no pitch to compare. */
function producedKindMatches(expectedKind: ExpectedNote["kind"], producedKind: ProducedNote["kind"]): boolean {
  if (producedKind === "drone-off") return false;
  if (expectedKind === "percussion") return producedKind === "percussion" || producedKind === "phrase";
  return producedKind !== "percussion";
}

export type CompareOptions = {
  /** Count a note as in place whatever instrument plays it. */
  anyInstrument?: boolean;
};

function pairCost(exp: ExpectedNote, prod: ProducedNote, { anyInstrument }: CompareOptions): number {
  const ownInstrument = prod.instrument === exp.instrument;
  if (!anyInstrument && !ownInstrument) return INF_COST;
  if (!producedKindMatches(exp.kind, prod.kind)) return INF_COST;
  const timeDelta = Math.abs(prod.time - exp.time);
  if (timeDelta > TIME_TOLERANCE) return INF_COST;
  const midiDelta = Math.abs(prod.midi - exp.midi);
  const pitchOk = exp.kind === "percussion" || midiDelta <= PITCH_TOLERANCE_SEMITONES;
  return timeDelta + (ownInstrument ? 0 : OTHER_INSTRUMENT_PENALTY) + (pitchOk ? 0 : PITCH_MISMATCH_PENALTY + midiDelta);
}

/**
 * Jonker-Volgenant assignment. Returns assignment[row] = col or -1 if unassigned.
 * Handles rectangular matrices by padding with INF on dummy columns.
 * O(n^2 m) where n = rows, m = max(rows, cols).
 */
function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  if (n === 0) return [];
  const origM = cost[0].length;
  if (origM === 0) return new Array(n).fill(-1);

  const m = Math.max(n, origM);
  const padded: number[][] = cost.map((row) => {
    if (row.length === m) return row;
    const r = [...row];
    while (r.length < m) r.push(INF_COST);
    return r;
  });
  while (padded.length < m) {
    padded.push(new Array(m).fill(INF_COST));
  }
  const dim = padded.length;

  const u = new Array<number>(dim + 1).fill(0);
  const v = new Array<number>(dim + 1).fill(0);
  const p = new Array<number>(dim + 1).fill(0);
  const way = new Array<number>(dim + 1).fill(0);

  for (let i = 1; i <= dim; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(dim + 1).fill(Number.POSITIVE_INFINITY);
    const used = new Array<boolean>(dim + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;

      for (let j = 1; j <= dim; j += 1) {
        if (used[j]) continue;
        const cur = padded[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= dim; j += 1) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }

      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }

  const assignment = new Array<number>(n).fill(-1);
  for (let j = 1; j <= dim; j += 1) {
    const row = p[j];
    if (row >= 1 && row <= n) {
      const col = j - 1;
      if (col < origM && padded[row - 1][col] < INF_COST) {
        assignment[row - 1] = col;
      }
    }
  }
  return assignment;
}

const HUNGARIAN_WINDOW_SECONDS = 3;
const HUNGARIAN_WINDOW_OVERLAP_SECONDS = TIME_TOLERANCE; // ensures any candidate within tolerance is in some window

/**
 * Run Hungarian per overlapping time window so we don't pay O(n^3) on
 * scores with thousands of notes. Windows overlap by TIME_TOLERANCE so any
 * cross-window matching candidate is still considered exactly once (the
 * window that contains the expected note's centre wins). The expected notes
 * just after a window take part without being settled, so that none before
 * them takes what is theirs.
 */
function windowedAssignment(expected: ExpectedNote[], produced: ProducedNote[], options: CompareOptions): number[] {
  const N = expected.length;
  const M = produced.length;
  const assignment = new Array<number>(N).fill(-1);
  if (N === 0 || M === 0) return assignment;

  const tStart = Math.min(expected[0].time, produced[0]?.time ?? 0);
  const tEnd = Math.max(expected[N - 1].time, produced[M - 1]?.time ?? 0);

  const expectedConsumed = new Array<boolean>(N).fill(false);
  const producedConsumed = new Array<boolean>(M).fill(false);

  // Two pointers per window for efficient slicing
  let expStart = 0;
  let prodStart = 0;

  for (let winStart = tStart; winStart <= tEnd; winStart += HUNGARIAN_WINDOW_SECONDS) {
    const winEnd = winStart + HUNGARIAN_WINDOW_SECONDS;
    const winEndPadded = winEnd + HUNGARIAN_WINDOW_OVERLAP_SECONDS;
    const winStartPadded = winStart - HUNGARIAN_WINDOW_OVERLAP_SECONDS;

    while (expStart < N && expected[expStart].time < winStart - HUNGARIAN_WINDOW_OVERLAP_SECONDS) expStart += 1;
    while (prodStart < M && produced[prodStart].time < winStartPadded) prodStart += 1;

    // Collect window candidates, with overlap padding: once for expected, twice for what they may match.
    const localExp: number[] = [];
    for (let i = expStart; i < N && expected[i].time < winEndPadded; i += 1) {
      if (!expectedConsumed[i]) localExp.push(i);
    }
    const localProd: number[] = [];
    for (let j = prodStart; j < M && produced[j].time < winEndPadded + HUNGARIAN_WINDOW_OVERLAP_SECONDS; j += 1) {
      if (!producedConsumed[j]) localProd.push(j);
    }
    if (localExp.length === 0 || localProd.length === 0) continue;

    const cost: number[][] = localExp.map((i) => localProd.map((j) => pairCost(expected[i], produced[j], options)));
    const localAssign = hungarian(cost);

    for (let li = 0; li < localExp.length; li += 1) {
      const lj = localAssign[li];
      if (lj < 0) continue;
      const expIdx = localExp[li];
      const prodIdx = localProd[lj];
      // Only commit if the expected note's centre is inside the window (not in the padded overlap zone)
      const inThisWindow = expected[expIdx].time >= winStart && expected[expIdx].time < winEnd;
      if (!inThisWindow) continue;
      assignment[expIdx] = prodIdx;
      expectedConsumed[expIdx] = true;
      producedConsumed[prodIdx] = true;
    }
  }

  return assignment;
}

export function compareProduced(score: MusicScore, produced: ProducedNote[], options: CompareOptions = {}): RenderAnalysis {
  const expected = buildExpectedNotes(score);

  if (expected.length === 0) {
    return {
      produced,
      expected,
      matches: [],
      missing: [],
      extra: produced.filter((p) => p.kind !== "drone-off"),
      counts: { expected: 0, produced: produced.length, matched: 0, wrongPitch: 0, missing: 0, extra: produced.length },
      accuracy: 0
    };
  }

  const N = expected.length;
  const M = produced.length;
  const sortedExpected = [...expected].sort((a, b) => a.time - b.time);
  const sortedProduced = [...produced].sort((a, b) => a.time - b.time);

  const assignment = windowedAssignment(sortedExpected, sortedProduced, options);

  // Map back to original (unsorted) indices
  const expIndexMap = new Map<ExpectedNote, number>();
  expected.forEach((e, i) => expIndexMap.set(e, i));
  const prodIndexMap = new Map<ProducedNote, number>();
  produced.forEach((p, i) => prodIndexMap.set(p, i));

  const matches: NoteMatch[] = [];
  const missing: ExpectedNote[] = [];
  const consumed = new Set<number>();

  for (let sortedI = 0; sortedI < N; sortedI += 1) {
    const exp = sortedExpected[sortedI];
    const sortedJ = assignment[sortedI];
    if (sortedJ < 0) {
      missing.push(exp);
      continue;
    }
    const prod = sortedProduced[sortedJ];
    const origJ = prodIndexMap.get(prod);
    if (origJ !== undefined) consumed.add(origJ);
    const midiDelta = prod.midi - exp.midi;
    const timeDelta = prod.time - exp.time;
    const pitchOk = exp.kind === "percussion" || prod.midi === exp.midi;
    matches.push({
      expected: exp,
      produced: prod,
      midiDelta,
      timeDelta,
      status: pitchOk ? "matched" : "wrong-pitch"
    });
  }

  const extra: ProducedNote[] = [];
  for (let j = 0; j < M; j += 1) {
    if (!consumed.has(j) && produced[j].kind !== "drone-off") {
      extra.push(produced[j]);
    }
  }

  const matched = matches.filter((m) => m.status === "matched").length;
  const wrongPitch = matches.filter((m) => m.status === "wrong-pitch").length;

  return {
    produced,
    expected,
    matches,
    missing,
    extra,
    counts: {
      expected: expected.length,
      produced: produced.length,
      matched,
      wrongPitch,
      missing: missing.length,
      extra: extra.length
    },
    accuracy: expected.length > 0 ? matched / expected.length : 0
  };
}
