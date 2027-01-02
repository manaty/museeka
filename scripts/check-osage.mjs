// Run with tsx. Pass an Osage checkout containing both release builds.
import { createServer } from "node:http";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { encodeSample, layer, presets } from "../src/sound/recipe.ts";
import { render } from "../src/sound/render.ts";

const root = resolve(process.argv[2]);
const dir = mkdtempSync(join(tmpdir(), "museeka-"));
const recipes = presets(true);
recipes.push({
  ...recipes[0],
  name: "PCM",
  layers: [{ ...layer("sample", 261.63, 1, 0, 0, 0), pcm: encodeSample(new Float32Array([0, 1, -1, 0])) }]
});
try {
  for (const recipe of recipes) {
    const json = join(dir, "recipe.json"),
      raw = join(dir, "take.f32");
    writeFileSync(json, JSON.stringify(recipe));
    const result = execFileSync(join(root, "target/release/examples/recipe"), [json, raw], { encoding: "utf8" });
    const native = readFileSync(raw);
    const samples = new Float32Array(native.buffer, native.byteOffset, native.byteLength / 4);
    const expected = render(recipe);
    assert.equal(expected.length, samples.length);
    const error = samples.reduce((d, x, i) => Math.max(d, Math.abs(x - expected[i])), 0);
    assert.ok(error < 0.00001, recipe.name + " differed by " + error);
    console.log(recipe.name, "max error", error, result);
  }
} finally {
  rmSync(dir, { recursive: true });
}

const wasm = readFileSync(join(root, "target/wasm32-unknown-unknown/release/osage_sound_web.wasm"));
const server = createServer((req, res) => {
  const file = req.url.slice(1);
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  if (file === "engine.wasm") return res.writeHead(200, { "Content-Type": "application/wasm" }).end(wasm);
  if (["osage-sound.js", "osage-sound-worklet.js", "recipes.js"].includes(file))
    return res
      .writeHead(200, { "Content-Type": "text/javascript" })
      .end(readFileSync(join(root, "crates/osage-sound-web/web", file)));
  res.writeHead(200, { "Content-Type": "text/html" }).end("<button>Start</button>");
});
const browser = await chromium.launch({ executablePath: process.env.CHROME });
try {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  await page.goto(base);
  await page.click("button");
  const report = await page.evaluate(async (recipes) => {
    const { Sound } = await import("/osage-sound.js");
    const module = await WebAssembly.compileStreaming(fetch("/engine.wasm"));
    const path = "room / bell : body";
    const scene = JSON.stringify({
      asset: {
        version: "2.0",
        extras: {
          osageObject: { version: 1, id: "demo", collisionMaterials: {}, acousticMaterials: {} },
          osageSound: { version: 0, contactSounds: {} }
        }
      },
      scene: 0,
      scenes: [
        {
          nodes: [0],
          extras: {
            osageSound: {
              seconds: 8,
              seed: 6,
              listener: { node: ["room", "ears"] },
              reverb: { secondsT60: [0.5, 0.4, 0.3] },
              air: { celsius: 20, humidityPercent: 50 }
            }
          }
        }
      ],
      nodes: [
        { children: [1, 2], extras: { osage: { id: "room" } } },
        { extras: { osage: { id: "ears" } } },
        {
          translation: [-2, 0, -1],
          extras: { osage: { id: "bell" }, osageSound: { emitters: [{ id: "body", voice: "tone", params: { level: 0 } }] } }
        }
      ]
    });
    const rows = [];
    for (const recipe of [null, ...recipes]) {
      const sound = new Sound(module, scene);
      const t = performance.now();
      const handle = recipe ? sound.bind(path, recipe) : null;
      const prepare = performance.now() - t;
      const l = new Float32Array(128),
        r = new Float32Array(128);
      const times = [],
        energy = [0, 0];
      for (let i = 0; i < 3000; i++) {
        if (recipe) {
          if (i % 300 === 0 && !sound.perform(handle, "play", { level: 0.8 })) throw Error("play");
          if (i % 300 === 80 && !sound.perform(handle, "control", { level: 0.5, speed: 1.5 })) throw Error("control");
          if (i % 300 === 260 && !sound.perform(handle, "stop")) throw Error("stop");
        }
        const start = performance.now();
        sound.render(l, r);
        times.push(performance.now() - start);
        for (let j = 0; j < 128; j++) {
          energy[0] += l[j] * l[j];
          energy[1] += r[j] * r[j];
        }
      }
      if (recipe && !(energy[0] > 0 && energy[1] > 0 && energy[0] !== energy[1])) throw Error("ears: " + energy);
      times.sort((a, b) => a - b);
      rows.push({
        name: recipe?.name ?? "reference",
        prepare,
        energy,
        p99: times[2970],
        over: times.filter((v) => v > 128 / 48).length
      });
    }
    const ctx = new AudioContext({ sampleRate: 48000 });
    await ctx.audioWorklet.addModule("/osage-sound-worklet.js");
    const node = new AudioWorkletNode(ctx, "osage-sound", {
      numberOfInputs: 0,
      outputChannelCount: [2],
      processorOptions: { module, scene, recipes: { [path]: recipes[4] } }
    });
    const analyser = ctx.createAnalyser();
    node.connect(analyser).connect(ctx.destination);
    await ctx.resume();
    const cost = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("worklet timeout")), 8000);
      node.onprocessorerror = () => reject(Error("processor error"));
      node.port.onmessage = ({ data }) => {
        if (data.error) reject(Error(data.error));
        if (data.ready) {
          node.port.postMessage({ perform: [path, "play", { level: 0.6 }] });
          setTimeout(() => node.port.postMessage({ perform: [path, "control", { speed: 2, level: 0.5 }] }), 250);
          setTimeout(() => node.port.postMessage({ cost: true }), 1200);
        }
        if (data.cost) {
          clearTimeout(timer);
          resolve(data.cost);
        }
      };
    });
    const samples = new Float32Array(2048);
    analyser.getFloatTimeDomainData(samples);
    if (!samples.some((v) => Math.abs(v) > 0.0001)) throw Error("silent worklet");
    node.port.postMessage({ perform: [path, "stop"] });
    await new Promise((resolve) => setTimeout(resolve, 900));
    analyser.getFloatTimeDomainData(samples);
    if (samples.some((v) => Math.abs(v) > 0.0001)) throw Error("stop failed");
    node.port.postMessage({ close: true });
    node.disconnect();
    const { openSounds } = await import("/recipes.js");
    const sounds = await openSounds(ctx, module, { motor: recipes[4], bell: recipes[0] }, analyser);
    sounds.listen([0, 0, 0]);
    sounds.move("motor", [-2, 0, -1]);
    sounds.play("motor", { level: 0.5 });
    sounds.play("bell", { note: 72 });
    sounds.release("bell", 72);
    sounds.control("motor", { speed: 1.5, level: 0.5 });
    await new Promise((resolve) => setTimeout(resolve, 400));
    analyser.getFloatTimeDomainData(samples);
    if (!samples.some((v) => Math.abs(v) > 0.0001)) throw Error("sound helper silent");
    sounds.stop("motor");
    sounds.close();
    await ctx.close();
    return { rows, cost };
  }, recipes);
  console.log(JSON.stringify(report, null, 2));
} finally {
  server.close();
  await browser.close();
}
