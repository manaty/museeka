import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { generateSceneFromScores } from "../src/generation/sceneGenerator";
import { parseIslandScene } from "../src/data/schema";
import { keepOpening, mergeTracks } from "../src/music/arrange";
import { parseMidiArrayBuffer } from "../src/music/midi";
import type { MusicScore } from "../src/core/types";

type Source = { id: string; name: string; file: string; maxDuration?: number };

const MIDI_SOURCES: Source[] = [
  { id: "ode_to_joy", name: "Ode to Joy", file: "public/data/midi/01-ode-to-joy.mid" },
  // The whole Canon lasts 324 s and 3,133 notes: too many stones for one island.
  { id: "pachelbel_canon", name: "Canon in D", file: "public/data/midi/02-pachelbel-canon.mid", maxDuration: 90 },
  { id: "frere_jacques", name: "Frère Jacques", file: "public/data/midi/03-frere-jacques.mid" },
  { id: "bach_prelude_c", name: "Prelude in C (BWV 846)", file: "public/data/midi/04-bach-prelude-c.mid" },
  { id: "greensleeves", name: "Greensleeves", file: "public/data/midi/05-greensleeves.mid" }
];

async function loadScore({ id, name, file, maxDuration = Infinity }: Source): Promise<MusicScore> {
  const buffer = await readFile(resolve(file));
  const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  return { ...keepOpening(mergeTracks(parseMidiArrayBuffer(bytes, name)), maxDuration), id: `path_${id}`, name };
}

const scenePath = resolve("public/data/museeka_demo_scene.json");
const reportPath = resolve("public/data/museeka_generation_report.json");
const sourcesPath = resolve("public/data/museeka_demo_sources.json");

const scores = await Promise.all(MIDI_SOURCES.map(loadScore));
for (const score of scores) {
  console.log(`Loaded ${score.name}: ${score.events.length} events, ${score.tracks?.length ?? 0} tracks, ${score.duration.toFixed(1)}s`);
}

console.log("Generating scene...");
const t0 = Date.now();
const { scene, reports, plans } = generateSceneFromScores(scores);
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

parseIslandScene(scene);

await mkdir(dirname(scenePath), { recursive: true });
await writeFile(scenePath, `${JSON.stringify(scene, null, 2)}\n`, "utf8");
await writeFile(reportPath, `${JSON.stringify({ version: "0.1", reports }, null, 2)}\n`, "utf8");
await writeFile(sourcesPath, `${JSON.stringify({ version: "0.1", scores }, null, 2)}\n`, "utf8");

console.log(`\nGenerated in ${elapsed}s: ${scene.paths.length} paths, ${scene.soundObjects.length} sound objects.`);
let exact = true;
for (const { scoreId, reuseRate, analysis } of plans) {
  const { matched, expected, extra, wrongPitch } = analysis.counts;
  exact &&= matched === expected && extra === 0;
  console.log(`  ${scoreId}: ${matched}/${expected} notes in place, ${wrongPitch} wrong, ${extra} extra, ${Math.round(reuseRate * 100)}% of moments reuse a stone`);
}

if (!exact) {
  console.error("\nThe demo island does not play its pieces note for note, so it must not be deployed.");
  process.exitCode = 1;
}
