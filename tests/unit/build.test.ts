// @vitest-environment node
import { build, type Rolldown } from "vite";
import { expect, it } from "vitest";

it("gives each page all of its code from the start: a new version of the site takes away the files of the one before", async () => {
  const { output } = (await build({ logLevel: "silent", build: { write: false } })) as Rolldown.RolldownOutput;
  expect(output.filter((file) => file.type === "chunk" && file.isEntry).map(({ name }) => name).sort()).toEqual(["home", "island", "studio"]);
  // Code asked for on the way, then work done beside the page.
  expect(output.flatMap((file) => (file.type === "chunk" ? file.dynamicImports : /\.js$/.test(file.fileName) ? [file.fileName] : []))).toEqual([]);
});
