// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { SCENES, startPiece } from "../../src/compose/scenes";
import { perform, passages, rehearse } from "../../src/compose/perform";
import { readPiece, setMeter } from "../../src/compose/piece";
import { withEnd } from "../../src/compose/game";
import { writeMidi } from "../../src/compose/files/midi";
import { ipa, syllables } from "../../src/compose/singing/lyrics";
import { arrange, choirSchema, sing, setText, ranges } from "../../src/compose/singing/score";
import { vocalSamples, vocalRate } from "../../src/compose/singing/synth";
import { musicXML, readMusicXML } from "../../src/compose/singing/musicxml";
import { rehearsal } from "../../src/studio/compose/choral";

const p = startPiece("stars", "Test");
const score = arrange(p, 0, "fr");
const sung = setText(score, "Bonjour _ le monde", "fr");
describe("Choir", () => {
  it("syllabifies spellings separately from the phonetic score", () => {
    expect(syllables("Bonjour le monde", "fr").map(ipa)).toEqual(["bɔ̃", "ʒuʁ", "lə", "mɔ̃d"]);
    expect(syllables("chan-ter _ la", "fr").map((x) => x.text)).toEqual(["chan", "ter", "_", "la"]);
    expect(syllables("hello world", "en").map(ipa)).toEqual(["hə", "lo", "wəɹld"]);
    expect(() => syllables("constructor", "fr")).not.toThrow();
  });
  it("arranges each scene in range on an ordered time grid", () => {
    for (const id of SCENES) {
      const piece = startPiece(id, id);
      piece.tide.forEach((_, i) => {
        const choir = arrange(piece, i, "fr");
        expect(choirSchema.safeParse(choir).success, id).toBe(true);
        choir.lines.forEach((line, d) =>
          expect(line.notes.every((n) => n.midi >= ranges[d][0] && n.midi <= ranges[d][1])).toBe(true)
        );
      });
    }
  });
  it("extends a vowel then releases its final consonant and leaves surplus notes silent", () => {
    const notes = sing(sung, p.meter, undefined, 128, 0, 0);
    expect(notes).toHaveLength(5);
    expect(notes[1].syllable.coda).toBe("");
    expect(notes[2].syllable).toMatchObject({ onset: "", vowel: "u", coda: "ʁ" });
    expect(score.lines[0].notes[0].text).toBe("la");
    expect(setText(score, "je", "fr", 2).lines.map((l) => l.notes[0].text)).toEqual(["la", "la", "je", "la"]);
  });
  it("keeps vocal events out of instrumental tracks, plays the requested passage and preserves them through WAV and MIDI preparation", () => {
    const piece = { ...p, tide: [p.tide[0], { ...p.tide[0], choir: sung }] };
    const performance = perform(piece);
    expect(performance.vocals?.[0].at).toBe(passages(piece)[1]);
    expect(perform(p).vocals).toBeUndefined();
    expect(rehearse(piece, p.tide[0].section, 1).vocals).toHaveLength(20);
    expect(withEnd(piece).vocals).toEqual(performance.vocals);
    expect(readPiece(JSON.parse(JSON.stringify(piece)))?.tide[1].choir).toEqual(sung);
    expect(new TextDecoder().decode(writeMidi(piece))).toContain("Soprano");
    expect(new TextDecoder().decode(writeMidi(piece))).toContain("jour");
  });
  it("preserves a valid vocal grid through a meter change", () => {
    const piece = { ...p, tide: [{ ...p.tide[0], choir: score }] };
    const changed = setMeter(piece, "6/8");
    expect(choirSchema.safeParse(changed.tide[0].choir).success).toBe(true);
    expect(changed.tide[0].choir!.lines[0].notes.every((n) => n.at + n.length <= 96)).toBe(true);
  });
  it("isolates the solo desk, follows the rehearsal bar, masks live voices with faders", () => {
    const solo = rehearsal(p, 0, score, 80, 1, false, 0, false);
    expect(solo.performance.sounds).toHaveLength(0);
    expect(solo.performance.vocals?.every((n) => n.desk === 1 && n.at + n.length <= 16)).toBe(true);
    expect(rehearsal(p, 0, score, 80, 2, false, 0, true).deskLevels).toEqual([0, 0, 0.78, 0]);
  });
  it("makes reproducible pitched samples and differentiates pronunciation, voice count and air", () => {
    const n = sing(score, p.meter, undefined, 128)[0];
    const base = {
      ...n,
      midi: 60,
      count: 1,
      vibrato: 0,
      spread: 0,
      air: 0,
      syllable: { text: "a", onset: "", vowel: "a", coda: "" }
    };
    const s = vocalSamples(base, 0.45);
    expect(s.length).toBe(Math.ceil(vocalRate * 0.45));
    expect(s.every((v) => Number.isFinite(v) && Math.abs(v) < 1)).toBe(true);
    const energy = (f: number) => {
      let x = 0,
        y = 0;
      for (let i = 2000; i < 8000; i++) {
        const a = (2 * Math.PI * i * f) / vocalRate;
        x += s[i] * Math.cos(a);
        y += s[i] * Math.sin(a);
      }
      return Math.hypot(x, y);
    };
    expect(energy(261.63)).toBeGreaterThan(energy(285) * 4 + 2);
    expect(s).toEqual(vocalSamples(base, 0.45));
    for (const variation of [{ count: 3, spread: 1 }, { air: 0.7 }, { syllable: { ...base.syllable, vowel: "u" } }]) {
      const b = vocalSamples({ ...base, ...variation }, 0.45);
      expect(s.some((v, i) => Math.abs(v - b[i]) > 0.01)).toBe(true);
    }
  });
  it("round trips written pitches and lyrics across a barline and rejects unsupported notation", () => {
    const test = structuredClone(sung);
    test.lines[0].notes = [{ ...test.lines[0].notes[0], at: 12, length: 9, text: "A&B", breath: true }];
    const xml = musicXML(test, "4/4", 8);
    expect(xml).toContain("A&amp;B");
    const back = readMusicXML(xml, score, "4/4", 8);
    expect(back.lines[0].notes).toHaveLength(1);
    expect(back.lines[0].notes[0]).toMatchObject({ at: 12, length: 9, text: "A&B", breath: true });
    expect(() => readMusicXML(xml, score, "3/4", 8)).toThrow();
    expect(() => readMusicXML(xml.replace("<note>", "<note><chord/>"), score, "4/4", 8)).toThrow();
    expect(() => readMusicXML('<!DOCTYPE fake [<!ENTITY test "hi">]><fake/>', score, "4/4", 8)).toThrow();
  });
});
