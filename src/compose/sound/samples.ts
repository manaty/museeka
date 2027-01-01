/** Recordings of real instruments, listed with the cents each one strays from its note. */
const RECORDED = {
  piano: "F2-3 A2-2 C3 E3-1 G3-1 C4 E4 G4+2 C5-1 G5+3 C6+2",
  harp: "A2-5 C3-3 E3-6 G3-8 B3-14 D4-13 A4-11 C5-11 E5-8 G5-6",
  guitar: "E2-2 A2+1 D3-2 G3-2 B3 E4-1 Gs4 B4 E5-3 A5-10",
  bells: "G4+13 C5+12 G5+14 C6+15 G6+16 C7+17",
  flute: "C4-3 E4-3 A4-2 C5 E5-1 A5+1 C6-4",
  violin: "G3-2 C4-6 E4+2 C5 G5+5",
  cello: "C2 A2 C3 E3-9 A3 C4+1 Ds4-2 A4",
  horn: "D3 A3 C4 D5 F5",
  bass: "As1-7 Cs2-5 E2-4 G2-4",
  electric: "E2-1 A2-1 Ds3 A3-1 Ds4-1 A4 Ds5+4 A5+1",
  sax: "F3+1 As3 Ds4 Gs4 Cs5 Fs5",
  trumpet: "As3 Ds4-4 G4-1 D5+1 A5+1",
  reeds: "Gs3+6 Ds4+8 Gs4+8 C5+5"
} as const;
export type RecordingId = keyof typeof RECORDED;

const FILES = import.meta.glob<string>(
  [
    "../../../node_modules/tonejs-instrument-piano-mp3/{F2,A2,C3,E3,G3,C4,E4,G4,C5,G5,C6}.mp3",
    "../../../node_modules/tonejs-instrument-harp-mp3/{A2,C3,E3,G3,B3,D4,A4,C5,E5,G5}.mp3",
    "../../../node_modules/tonejs-instrument-guitar-nylon-mp3/{E2,A2,D3,G3,B3,E4,Gs4,B4,E5,A5}.mp3",
    "../../../node_modules/tonejs-instrument-xylophone-mp3/{G4,C5,G5,C6,G6,C7}.mp3",
    "../../../node_modules/tonejs-instrument-flute-mp3/{C4,E4,A4,C5,E5,A5,C6}.mp3",
    "../../../node_modules/tonejs-instrument-violin-mp3/{G3,C4,E4,C5,G5}.mp3",
    "../../../node_modules/tonejs-instrument-cello-mp3/{C2,A2,C3,E3,A3,C4,Ds4,A4}.mp3",
    "../../../node_modules/tonejs-instrument-french-horn-mp3/{D3,A3,C4,D5,F5}.mp3",
    "../../../node_modules/tonejs-instrument-bass-electric-mp3/{As1,Cs2,E2,G2}.mp3",
    "../../../node_modules/tonejs-instrument-guitar-electric-mp3/{E2,A2,Ds3,A3,Ds4,A4,Ds5,A5}.mp3",
    "../../../node_modules/tonejs-instrument-saxophone-mp3/{F3,As3,Ds4,Gs4,Cs5,Fs5}.mp3",
    "../../../node_modules/tonejs-instrument-trumpet-mp3/{As3,Ds4,G4,D5,A5}.mp3",
    "../../../node_modules/tonejs-instrument-harmonium-mp3/{Gs3,Ds4,Gs4,C5}.mp3"
  ],
  { eager: true, query: "?url", import: "default" }
);

const FOLDERS: Record<RecordingId, string> = {
  piano: "piano", harp: "harp", guitar: "guitar-nylon", bells: "xylophone", flute: "flute",
  violin: "violin", cello: "cello", horn: "french-horn", bass: "bass-electric", electric: "guitar-electric",
  sax: "saxophone", trumpet: "trumpet", reeds: "harmonium"
};

/** A recording ready to play: `pitch` is the MIDI number it really sounds, fractions included. */
export type Recording = { pitch: number; buffer: AudioBuffer };

const NOTES = ["C", "Cs", "D", "Ds", "E", "F", "Fs", "G", "Gs", "A", "As", "B"];
/** No note of a composition lasts longer than its bar. */
const LONGEST = 8;
const LOUDNESS = 0.12;

/** Starts a recording on its attack, ends it softly, and brings it to the loudness of the others. */
function trim(context: BaseAudioContext, source: AudioBuffer): AudioBuffer {
  const { sampleRate: rate } = source;
  const from = source.getChannelData(0);
  let peak = 0;
  for (const value of from) peak = Math.max(peak, Math.abs(value));
  const onset = Math.max(0, from.findIndex((value) => Math.abs(value) > peak * 0.08) - Math.round(rate * 0.004));
  const length = Math.min(from.length - onset, Math.round(rate * LONGEST));
  const buffer = context.createBuffer(1, length, rate);
  const to = buffer.getChannelData(0);
  to.set(from.subarray(onset, onset + length));
  // The loudest tenth of a second is what the ear judges a note by.
  const window = Math.round(rate / 10);
  let loudest = 0;
  for (let start = 0; start + window < Math.min(length, rate * 2); start += window) {
    let energy = 0;
    for (let index = start; index < start + window; index++) energy += to[index] ** 2;
    loudest = Math.max(loudest, Math.sqrt(energy / window));
  }
  const gain = LOUDNESS / (loudest || LOUDNESS);
  const fade = Math.min(length, Math.round(rate * 0.25));
  for (let index = 0; index < length; index++) to[index] *= gain * Math.min(1, index / (rate * 0.002), (length - index) / fade);
  return buffer;
}

async function load(id: RecordingId): Promise<Recording[]> {
  // Any context can decode, and this one needs no click from the visitor.
  const context = new OfflineAudioContext(1, 1, 44100);
  return Promise.all(
    RECORDED[id].split(" ").map(async (entry) => {
      const [, name, octave, cents] = /^([A-G]s?)(\d)([+-]\d+)?$/.exec(entry)!;
      const url = FILES[`../../../node_modules/tonejs-instrument-${FOLDERS[id]}-mp3/${name}${octave}.mp3`];
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${response.status} ${url}`);
      const buffer = trim(context, await context.decodeAudioData(await response.arrayBuffer()));
      return { pitch: (Number(octave) + 1) * 12 + NOTES.indexOf(name) + Number(cents ?? 0) / 100, buffer };
    })
  );
}

const loading = new Map<RecordingId, Promise<Recording[]>>();

/** Each instrument is fetched once. A failure is forgotten, so that it can be tried again. */
export function recordings(id: RecordingId): Promise<Recording[]> {
  const known = loading.get(id);
  if (known) return known;
  const request = load(id);
  loading.set(id, request);
  request.catch(() => loading.delete(id));
  return request;
}

/** The recording that needs the least stretching to sound a note. */
export const nearest = (list: Recording[], midi: number): Recording =>
  list.reduce((best, each) => (Math.abs(each.pitch - midi) < Math.abs(best.pitch - midi) ? each : best));
