import { barOf, type Meter } from "../rhythm";
import { choirSchema, desks, entryAt, type Choir, type Entry } from "./score";
import { ipa, syllables } from "./lyrics";

const clean = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pitchClasses = [0, 2, 4, 5, 7, 9, 11];
export function spelling(midi: number, flat = false) {
  const pc = midi % 12;
  const position = flat ? pitchClasses.findIndex((p) => p >= pc) : pitchClasses.filter((p) => p <= pc).length - 1;
  return {
    step: "CDEFGAB"[position],
    alter: pc - pitchClasses[position],
    octave: Math.floor(midi / 12) - 1,
    diatonic: Math.floor(midi / 12) * 7 + position
  };
}

/** Score-partwise, one monophonic line per desk. Divide notes at barlines with ties. */
export function musicXML(score: Choir, meter: Meter, bars: number) {
  const bar = barOf(meter),
    [beats, unit] = meter.split("/");
  let parts = "",
    names = "";
  for (const [d, l] of score.lines.entries()) {
    const id = "P" + (d + 1);
    names += '<score-part id="' + id + '"><part-name>' + desks[d] + "</part-name></score-part>";
    parts += '<part id="' + id + '">';
    for (let i = 0; i < bars; i++) {
      parts += '<measure number="' + (i + 1) + '">';
      if (!i)
        parts +=
          "<attributes><divisions>4</divisions><time><beats>" +
          beats +
          "</beats><beat-type>" +
          unit +
          "</beat-type></time><clef>" +
          (d < 2 ? "<sign>G</sign><line>2</line>" : "<sign>F</sign><line>4</line>") +
          "</clef></attributes>";
      const end = (i + 1) * bar;
      let at = i * bar;
      const rest = (until: number) => {
        if (until > at) parts += "<note><rest/><duration>" + (until - at) + "</duration></note>";
        at = until;
      };
      for (const n of l.notes) {
        if (!n.text || n.at >= end || n.at + n.length <= at) continue;
        if (n.at > at) rest(n.at);
        const { step, alter, octave } = spelling(n.midi);
        const finish = Math.min(end, n.at + n.length);
        const stop = n.at < at,
          start = finish < n.at + n.length;
        const ties = (tag: string) =>
          (stop ? "<" + tag + ' type="stop"/>' : "") + (start ? "<" + tag + ' type="start"/>' : "");
        parts +=
          "<note><pitch><step>" +
          step +
          "</step><alter>" +
          alter +
          "</alter><octave>" +
          octave +
          "</octave></pitch><duration>" +
          (finish - at) +
          "</duration>" +
          ties("tie");
        if (stop || start || n.breath)
          parts +=
            "<notations>" +
            ties("tied") +
            (n.breath && !start ? "<articulations><breath-mark/></articulations>" : "") +
            "</notations>";
        if (!stop && n.text)
          parts += "<lyric>" + (n.text === "_" ? "<extend/>" : "<text>" + clean(n.text) + "</text>") + "</lyric>";
        parts += "</note>";
        at = finish;
      }
      rest(end);
      parts += "</measure>";
    }
    parts += "</part>";
  }
  return (
    '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list>' +
    names +
    "</part-list>" +
    parts +
    "</score-partwise>"
  );
}

export function readMusicXML(xml: string, base: Choir, meter: Meter, bars: number): Choir {
  const fail = (): never => {
    throw new Error("Unsupported score");
  };
  if (xml.length > 1500000 || /<!ENTITY|<!DOCTYPE[^>]*\[/i.test(xml)) fail();
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const root = doc.documentElement;
  const parts = Array.from(root.children).filter((e) => e.localName === "part");
  if (
    root.localName !== "score-partwise" ||
    !parts.length ||
    parts.length > 4 ||
    root.querySelector("backup,forward,chord,grace,transpose,unpitched,repeat")
  )
    fail();
  const bar = barOf(meter);
  const lines = base.lines.map((l, d) => {
    const notes: Entry[] = [];
    if (!parts[d]) return { ...l, on: false, notes };
    const measures = Array.from(parts[d].children).filter((e) => e.localName === "measure");
    if (measures.length > bars || !measures.length) fail();
    let divisions = 0;
    for (const [m, measure] of measures.entries()) {
      let at = m * bar;
      const value = (parent: Element, tag: string) => parent.querySelector(tag)?.textContent?.trim();
      for (const e of measure.children) {
        if (e.localName === "attributes") {
          divisions = Number(value(e, "divisions") ?? divisions);
          if (e.querySelector("time") && value(e, "beats") + "/" + value(e, "beat-type") !== meter) fail();
        }
        if (e.localName !== "note") continue;
        const length = (Number(value(e, "duration")) * 4) / divisions;
        if (!Number.isInteger(length) || length < 1 || at + length > (m + 1) * bar) fail();
        if (!e.querySelector("rest")) {
          const p = "CDEFGAB".indexOf(value(e, "step") ?? "?");
          const midi = 12 * (1 + Number(value(e, "octave"))) + pitchClasses[p] + Number(value(e, "alter") ?? 0);
          const last = notes.at(-1);
          if (
            e.querySelector('tie[type="stop"], tied[type="stop"]') &&
            last &&
            last.at + last.length === at &&
            last.midi === midi
          ) {
            last.length += length;
            last.breath = !!e.querySelector("breath-mark");
          } else {
            const text = value(e, "lyric text") || (e.querySelector("lyric extend") ? "_" : "la");
            const sound = text === "_" ? (last?.sound ?? "a") : syllables(text, base.language).map(ipa).join("");
            notes.push({ ...entryAt(at, length, midi), text, sound, breath: !!e.querySelector("breath-mark") });
          }
        }
        at += length;
      }
    }
    return { ...l, on: !!notes.length, notes };
  });
  if (!lines.some((l) => l.notes.length)) fail();
  return choirSchema.parse({
    ...base,
    lyrics: lines
      .find((l) => l.on)!
      .notes.map((n) => n.text)
      .join(" "),
    lines
  });
}
