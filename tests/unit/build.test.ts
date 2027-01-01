// @vitest-environment node
import { build, type Rolldown } from "vite";
import { beforeAll, expect, it } from "vitest";

type Output = Rolldown.RolldownOutput["output"];
type Chunk = Extract<Output[number], { type: "chunk" }>;

let output: Output;
beforeAll(async () => {
  ({ output } = (await build({ logLevel: "silent", build: { write: false } })) as Rolldown.RolldownOutput);
});

const chunks = () => output.filter((file): file is Chunk => file.type === "chunk");

/** A page's code, with everything it asks for. */
function codeOf(page: string): Chunk[] {
  const all = new Map(chunks().map((chunk) => [chunk.fileName, chunk]));
  const code = new Set([chunks().find(({ isEntry, name }) => isEntry && name === page)!]);
  for (const { imports } of code) for (const name of imports) code.add(all.get(name)!);
  return [...code];
}

it("gives each page all of its code from the start: a new version of the site takes away the files of the one before", () => {
  expect(chunks().filter(({ isEntry }) => isEntry).map(({ name }) => name).sort()).toEqual(["home", "island", "studio"]);
  // Code asked for on the way, then work done beside the page.
  expect(output.flatMap((file) => (file.type === "chunk" ? file.dynamicImports : /\.js$/.test(file.fileName) ? [file.fileName] : []))).toEqual([]);
});

it("opens on a page without the 3D of the island, nor the lessons, nor the ear", () => {
  const heavy = (page: string) => codeOf(page).flatMap(({ moduleIds }) => moduleIds).filter((id) => /node_modules\/(three|tone)\/|src\/(graphics\/MuseekaRenderer|hearing\/|studio\/pages\/)/.test(id));
  expect(heavy("home")).toEqual([]);
  expect(heavy("island").length).toBeGreaterThan(0);
});
