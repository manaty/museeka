import { beforeEach, describe, expect, it } from "vitest";
import type { MusicEvent } from "../../src/core/types";
import type { MelodyExtractionCandidate } from "../../src/melody/extraction/extractor";
import { loadLooks, saveLooks } from "../../src/studio/instruments/looks";
import { instrumentsOf, melodyEvents, rollFrame, rollNotes } from "../../src/studio/midi/roll";
import { readRoute, readSubject } from "../../src/studio/router";
import { deleteMidi, getMidi, listMidis, MidiStorageQuotaError, saveMidi } from "../../src/studio/storage";

const event = (parts: Partial<MusicEvent>): MusicEvent => ({ id: "e", time: 2, duration: 1, kind: "note", notes: ["C4"], velocity: 0.8, channel: 0, instrument: "piano", ...parts });

describe("the address of a page", () => {
  it("says what the page was opened on, and survives a mistyped one", () => {
    const open = (hash: string) => {
      window.location.hash = hash;
      return [readRoute(), readSubject()];
    };
    expect(open("#/music/builtin_pachelbel")).toEqual(["music", "builtin_pachelbel"]);
    expect(open("#/music/%E0%A4%A")).toEqual(["music", null]);
    expect(open("#/nowhere")).toEqual(["home", null]);
  });
});

describe("the look of each instrument", () => {
  beforeEach(() => window.localStorage.clear());

  it("starts empty and comes back as it was saved", () => {
    expect(loadLooks()).toEqual({});
    saveLooks({ cello: { model: "tree", color: "#aa5500" } });
    expect(loadLooks()).toEqual({ cello: { model: "tree", color: "#aa5500" } });
  });

  it("adopts the former Objects page's presets, skipping those it cannot read", () => {
    const presets = [
      { id: "1", name: "Crab", instrument: "violin", visual: "crab", color: "#ff5533" },
      { id: "2", name: "No such shape", instrument: "flute", visual: "teapot", color: "#ffffff" },
      { id: "3", name: "Not a color", instrument: "harp", visual: "tree", color: "red" }
    ];
    window.localStorage.setItem("museeka.studio.objectPresets.v1", JSON.stringify(presets));
    expect(loadLooks()).toEqual({ violin: { model: "crab", color: "#ff5533" } });
    saveLooks({});
    expect(loadLooks()).toEqual({});
  });
});

describe("a song too big for the browser to keep", () => {
  beforeEach(() => window.localStorage.clear());

  it("stays in the library until the page closes, without pushing out the others", () => {
    const song = (id: string, name: string) => ({ id, fileName: `${id}.mid`, importedAt: 0, score: { id, name, tempo: 120, duration: 8, events: [event({})] } });
    saveMidi(song("small", "Small"));
    expect(() => saveMidi(song("huge", "Huge".padEnd(12_000_000, "!")))).toThrow(MidiStorageQuotaError);
    expect(listMidis().map(({ id }) => id)).toEqual(["small"]);
    expect(getMidi("huge")?.fileName).toBe("huge.mid");
    deleteMidi("huge");
    expect(getMidi("huge")).toBeUndefined();
    expect(getMidi("small")).toBeDefined();
  });
});

describe("the MIDI page's piano roll", () => {
  it("draws a run in its own rhythm, not spread evenly", () => {
    const phrase = [
      { dt: 0, note: "C4", duration: 0.1, velocity: 0.8 },
      { dt: 0.1, note: "E4", duration: 0.1, velocity: 0.8 },
      { dt: 0.7, note: "G4", duration: 0.3, velocity: 0.8, instrument: "flute" as const }
    ];
    const run = event({ kind: "phrase", notes: phrase.map(({ note }) => note), phrase });
    expect(rollNotes([run]).map(({ time, midi }) => [time, midi])).toEqual([[2, 60], [2.1, 64], [2.7, 67]]);
    expect(instrumentsOf([run])).toEqual(["piano", "flute"]);
  });

  it("frames any number of notes, with a little air around them", () => {
    const note = { time: 4, duration: 2, midi: 60, kind: "note" as const };
    expect(rollFrame([])).toMatchObject({ duration: 1 });
    expect(rollFrame([note, { ...note, time: 0, midi: 72 }])).toEqual({ duration: 6, lowest: 59, span: 15 });
    expect(rollFrame(Array.from({ length: 300_000 }, () => note))).toEqual({ duration: 6, lowest: 59, span: 12 });
  });

  it("stacks the notes of a chord", () => {
    expect(rollNotes([event({ kind: "chord", notes: ["C4", "E4", "G4"] })])).toEqual([60, 64, 67].map((midi) => ({ time: 2, duration: 1, midi, kind: "chord" })));
  });

  it("plays a melody on its own from its first note, at its own tempo", () => {
    const notes = [
      { id: "b", midi: 64, tick: 960, durationTicks: 480, velocity: 0.7 },
      { id: "a", midi: 60, tick: 480, durationTicks: 240, velocity: 0.7 }
    ];
    const candidate = { melody: { id: "m", name: "m", ppq: 480, tempo: 120, notes } } as MelodyExtractionCandidate;
    expect(melodyEvents(candidate).map(({ time, duration, notes }) => [time, duration, ...notes])).toEqual([[0, 0.25, "C4"], [0.5, 0.5, "E4"]]);
  });
});
