import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

const minimalMidi = Uint8Array.from([
  0x4d, 0x54, 0x68, 0x64, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00, 0x01, 0x01, 0xe0,
  0x4d, 0x54, 0x72, 0x6b, 0x00, 0x00, 0x00, 0x14,
  0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20,
  0x00, 0x90, 0x3c, 0x40,
  0x83, 0x60, 0x80, 0x3c, 0x00,
  0x00, 0xff, 0x2f, 0x00
]);

async function expectCanvasHasVariedPixels(page: Page, hostTestId: string) {
  const canvas = page.getByTestId(hostTestId).locator("canvas");
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(600);
  // Judge what is on screen: the WebGL buffer itself is cleared once presented.
  const png = (await canvas.screenshot({ path: `test-results/${hostTestId}.png` })).toString("base64");
  const uniqueColors = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const copy = document.createElement("canvas");
    copy.width = image.width;
    copy.height = image.height;
    const context = copy.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const colors = new Set<string>();
    for (const x of [0.2, 0.5, 0.8]) {
      for (const y of [0.25, 0.5, 0.75]) {
        colors.add(context.getImageData(Math.floor(image.width * x), Math.floor(image.height * y), 1, 1).data.join(","));
      }
    }
    return colors.size;
  }, png);
  expect(uniqueColors).toBeGreaterThan(3);
}

async function startDemo(page: Page) {
  await page.goto("/island/");
  const startButton = page.getByTestId("start-button");
  await expect(startButton).toBeEnabled({ timeout: 45_000 });
  await startButton.click();
  await expect(page.getByTestId("player")).toBeVisible();
}

async function playToTheEnd(page: Page) {
  await page.getByTestId("seek").evaluate((element: HTMLInputElement) => {
    element.value = String(Number(element.max) - 1);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.getByTestId("finale")).toBeVisible({ timeout: 20_000 });
}

type Point = [x: number, y: number];

async function middle(locator: Locator): Promise<Point> {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return [x + width / 2, y + height / 2];
}

/** Draws with the mouse from point to point, without letting go. */
async function draw(page: Page, start: Point, ...points: Point[]) {
  await page.mouse.move(...start);
  await page.mouse.down();
  for (const point of points) await page.mouse.move(...point, { steps: 14 });
  await page.mouse.up();
}

/** Leaves the page, as far as it can tell. A browser may keep it in its memory, and show it again as it was. */
const leave = (page: Page) => page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));

test("public demo plays, and stones sing until one leaves", async ({ page }) => {
  await startDemo(page);
  const play = page.getByTestId("play-toggle");
  await expect(play).toHaveAccessibleName(/pause/i, { timeout: 10_000 });
  await expect(page.locator(".sung span").first()).toBeAttached({ timeout: 20_000 });
  await expectCanvasHasVariedPixels(page, "demo-canvas-host");
  await leave(page);
  await expect(play).toHaveAccessibleName(/play/i);
});

test("an island that cannot be drawn leaves the way out in sight", async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await page.goto("/island/");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByTestId("to-home").click();
  await expect(page.getByTestId("listen")).toBeVisible();
});

test("whatever plays in the Studio falls silent when one leaves, and waits for whoever comes back", async ({ page }) => {
  for (const [address, button] of [["learn/light", "play"], ["learn/mix", "play"], ["midi", "midi-play"]]) {
    await page.goto(`/studio/#/${address}`);
    const play = page.getByTestId(button);
    await play.click();
    await expect(play, address).toHaveAccessibleName("Pause");
    await leave(page);
    await expect(play, address).toHaveAccessibleName("Play");
  }

  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("descend").click();
  await expect(page.locator("li.here")).toHaveCount(1);
  await leave(page);
  await expect(page.locator("li.here")).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem("museeka.studio.lessons.v1", '["light"]'));
  await page.goto("/studio/#/learn");
  const phrase = page.getByTestId("hear-phrase");
  const atRest = await phrase.innerText();
  await phrase.click();
  await expect(phrase).not.toHaveText(atRest);
  await leave(page);
  await expect(phrase).toHaveText(atRest);
});

test("public demo offers every piece and switches between them", async ({ page }) => {
  await startDemo(page);
  await page.getByTestId("track-button").click();
  const tracks = page.getByTestId("track-list").getByRole("button");
  await expect(tracks).toHaveCount(5);
  await tracks.filter({ hasText: "Greensleeves" }).click();
  await expect(page.getByTestId("track-button")).toContainText("Greensleeves");
});

test("the end of a piece opens the finale, which leads to the next one", async ({ page }) => {
  await startDemo(page);
  await playToTheEnd(page);
  await page.getByTestId("finale-next").click();
  await expect(page.getByTestId("track-button")).toContainText("Canon");
});

test("between two pieces, an invitation to another tool comes, gets in nobody's way and leaves; the next pause brings another", async ({ page }) => {
  test.slow(); // two pauses, left to run their course
  await startDemo(page);
  await playToTheEnd(page);
  const invitation = page.getByTestId("invitation");
  await expect(invitation).toBeVisible({ timeout: 20_000 });
  const first = await invitation.getByRole("heading").innerText();
  for (const [width, height] of [[390, 844], [844, 390], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    for (const button of await page.locator(".finale-actions button").all()) await button.click({ trial: true });
  }
  await expect(invitation).toBeHidden({ timeout: 20_000 });
  await expect(page.getByTestId("finale")).toBeVisible();
  await expect(page.getByTestId("track-button")).toContainText("Canon", { timeout: 20_000 });

  await playToTheEnd(page);
  await expect(invitation).toBeVisible({ timeout: 20_000 });
  await expect(invitation.getByRole("heading")).not.toHaveText(first);
  await page.keyboard.press("Escape");
  await expect(invitation).toBeHidden();
  await expect(page.getByTestId("finale")).toBeVisible();
});

test("the ways out of the island stay in sight while the music plays, even when nobody moves", async ({ page }) => {
  await page.goto("/island/");
  const way = page.getByTestId("to-studio");
  await expect(page.getByTestId("start-button")).toBeEnabled({ timeout: 45_000 });
  await expect(way).toBeHidden();
  await page.getByTestId("start-button").click();
  await expect(page.locator(".demo")).toHaveClass(/idle/, { timeout: 20_000 });
  await expect(page.getByTestId("player")).toHaveCSS("opacity", "0");
  expect(await page.locator(".ways").evaluate((element) => Number(getComputedStyle(element).opacity))).toBeGreaterThan(0.5);
  await expect(page.getByTestId("to-home")).toHaveAttribute("href", "/");
  await way.click();
  await expect(page).toHaveURL(/\/studio\/#\/music$/);
  await expect(page.getByTestId("grow")).toBeVisible();
});

test("an invitation leads to its tool", async ({ page }) => {
  await startDemo(page);
  await playToTheEnd(page);
  await page.getByTestId("invitation-link").click({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/studio\/#\/music$/);
  await expect(page.getByTestId("grow")).toBeVisible();
});

test("visitors can fly the island themselves and come back", async ({ page }) => {
  await startDemo(page);
  await page.getByTestId("mode-freefly").click();
  await expect(page.getByTestId("flight")).toBeVisible();
  await expect(page.getByTestId("player")).toHaveCount(0);
  // The mouse may be captured for looking around, so the way back is a key.
  await page.keyboard.press("f");
  await expect(page.getByTestId("player")).toBeVisible();
});

test("public demo renders on mobile without overflowing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startDemo(page);
  await expectCanvasHasVariedPixels(page, "demo-canvas-host");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("on a phone held sideways, every piece can be chosen", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 331 });
  await startDemo(page);
  for (const name of ["Ode", "Canon", "Jacques", "Prelude", "Greensleeves"]) {
    await page.getByTestId("track-button").click();
    await page.getByTestId("track-list").getByRole("button", { name }).click();
    await expect(page.getByTestId("track-button")).toContainText(name);
  }
});

test("studio imports MIDI, edits objects and keeps export available", async ({ page }) => {
  await page.goto("/studio/#/legacy");
  await expect(page.getByTestId("pipeline-panel")).toBeVisible();
  await expect(page.getByTestId("studio-stage-source")).toBeVisible();
  await expect(page.getByTestId("top-path-select")).toBeVisible();
  await expect(page.getByTestId("top-path-select").locator("option")).toHaveCount(5);
  await page.getByTestId("top-path-select").selectOption({ label: "Canon Ground" });
  await expect(page.getByTestId("pipeline-panel")).toContainText("Canon Ground");
  await page.getByTestId("top-path-select").selectOption({ label: "C Major Prelude" });
  await page.getByTestId("studio-stage-source").click();
  await expect(page.getByTestId("studio-canvas-host")).toHaveCount(0);
  await expect(page.getByTestId("midi-visualizer")).toBeVisible();
  await expect(page.getByTestId("midi-roll")).toBeVisible();
  await expect(page.getByTestId("raw-midi-table")).toContainText("Score interne");
  await expect(page.getByTestId("midi-column-help")).toContainText("début en secondes");

  await page.getByTestId("midi-input").setInputFiles({
    name: "demo.mid",
    mimeType: "audio/midi",
    buffer: Buffer.from(minimalMidi)
  });

  await expect(page.getByText(/MIDI importé/)).toBeVisible();
  await expect(page.getByTestId("raw-midi-table")).toContainText("MIDI parsé");
  await expect(page.getByTestId("raw-midi-table")).toContainText("C4");
  await expect(page.getByTestId("midi-play-button")).toBeEnabled();
  await page.getByTestId("studio-stage-analysis").click();
  await expect(page.getByTestId("analysis-events")).toContainText("note");
  await page.getByTestId("studio-stage-spatial-fold").click();
  await expectCanvasHasVariedPixels(page, "studio-canvas-host");
  await expect(page.getByTestId("render-analysis")).toContainText("1 correctes");
  await page.getByTestId("add-object").click();
  await expect(page.getByTestId("object-inspector")).toBeVisible();
  await expect(page.getByTestId("export-json")).toBeVisible();
});

test("the Studio grows an island that sings every note, keeps it, and opens it in the public player", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("grow-island").click();
  await expect(page.getByTestId("song-choices").locator("input:checked")).toHaveCount(1);
  // It is kept even for someone who leaves as soon as they see it.
  await page.evaluate(() => {
    const maker = document.querySelector<HTMLElement>("[data-testid=island-maker]")!;
    new MutationObserver((_, watch) => {
      if (maker.dataset.phase !== "ready") return;
      watch.disconnect();
      dispatchEvent(new PageTransitionEvent("pagehide"));
      maker.dataset.kept = String(localStorage.getItem("museeka.studio.island.v1") !== null);
    }).observe(maker, { attributes: true });
  });
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
  await expect(page.getByTestId("island-maker")).toHaveAttribute("data-kept", "true");
  await expectCanvasHasVariedPixels(page, "island-maker");

  await page.reload();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 30_000 });

  await page.getByTestId("watch").click();
  await expect(page.getByTestId("start-button")).toBeEnabled({ timeout: 45_000 });
  await page.getByTestId("start-button").click();
  await expect(page.locator(".sung span").first()).toBeAttached({ timeout: 20_000 });
  await page.getByTestId("to-studio").click();
  await expect(page.getByTestId("transport")).toBeVisible();
});

test("a song for several instruments has a firefly for each, in the Studio and in the player", async ({ page }) => {
  await page.goto("/studio/#/music");
  const songs = page.getByTestId("song-choices").getByRole("listitem");
  await expect(songs.locator("input:checked")).toHaveCount(1);
  await songs.locator("input:checked").uncheck();
  await songs.filter({ hasText: "Canon" }).getByRole("checkbox").check();
  await expect(page.getByTestId("ask-hint")).toContainText("3");
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
  const instruments = await page.getByTestId("voices").getByRole("listitem").allInnerTexts();
  expect(instruments).toHaveLength(3);

  await page.getByTestId("watch").click();
  await page.getByTestId("start-button").click({ timeout: 45_000 });
  const legend = page.getByTestId("voices");
  await expect(legend.getByRole("listitem")).toHaveText(instruments);

  // It makes way for the settings, and stays off the player as long as that is in use.
  await page.getByTestId("settings-button").click();
  await expect(legend).toBeHidden();
  await page.getByTestId("settings-button").click();
  await expect(legend).toBeVisible();
  await expect(page.locator(".demo")).toHaveClass(/idle/, { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await expect(page.getByTestId("player")).toHaveCSS("opacity", "1");
  const [{ y, height }, seek] = await Promise.all([legend, page.getByTestId("seek")].map(async (part) => (await part.boundingBox())!));
  expect(y + height).toBeLessThanOrEqual(seek.y);
});

test("a MIDI file added to the Studio becomes an island", async ({ page }) => {
  await page.goto("/studio/#/midi");
  await expect(page.getByTestId("midi-library").getByRole("listitem")).toHaveCount(5);
  await page.getByTestId("midi-file").setInputFiles({ name: "one-note.mid", mimeType: "audio/midi", buffer: Buffer.from(minimalMidi) });
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("one-note");
  await page.getByTestId("midi-to-island").click();
  const chosen = page.getByTestId("song-choices").getByRole("listitem").filter({ has: page.locator("input:checked") });
  await expect(chosen).toHaveText(/one-note/);
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
});

test("a lesson is taken by ear, then by hand, and keeps its star lit", async ({ page }) => {
  await page.goto("/studio/#/learn");
  await expect(page.getByTestId("hear-phrase")).toHaveCount(0);
  await page.getByTestId("carry-on").click();
  await page.getByTestId("version-1").click();
  await page.getByTestId("begin").click();
  await expect(page.getByTestId("learned")).toHaveCount(0);
  const [x, y] = await middle(page.locator(".sky .disc"));
  await draw(page, [x, y], [x - 260, y + 275]);
  await expect(page.getByTestId("learned")).toBeVisible();
  await page.getByTestId("next").click();
  await expect(page).toHaveURL(/#\/learn\/journey$/);
  await page.goto("/studio/#/learn");
  await page.reload();
  await expect(page.getByTestId("to-light")).toHaveClass(/lit/);
  await expect(page.getByTestId("to-journey")).not.toHaveClass(/lit/);
  await expect(page.getByTestId("hear-phrase")).toBeVisible();
});

test("in the lesson of the wheel, each instrument can rest, and wakes with a new pebble", async ({ page }) => {
  await page.goto("/studio/#/learn/wheel");
  const plays = (player: string, does: boolean) => expect(page.getByTestId(`sound-${player}`)).toHaveAttribute("aria-pressed", String(does));
  const press = async (ring: string, ...steps: number[]) => {
    await page.getByTestId(`ring-${ring}`).click();
    for (const step of steps) await page.getByTestId(`step-${step}`).press("Enter");
  };
  const resting = page.locator(".wheel .pebble.resting");
  await expect(page.locator(".players li")).toHaveCount(8);

  // Two versions are compared with the same instruments. Neither can be changed.
  await page.getByTestId("sound-grain").click();
  await expect(resting).toHaveCount(4);
  await page.getByTestId("version-2").click();
  await expect(resting).toHaveCount(8);
  await press("grain", 2);
  await plays("grain", false);
  await page.getByText("Melody", { exact: true }).click();
  await plays("melody", false);

  // Who rests is no change to the piece, but whoever is given a pebble plays it.
  await page.getByTestId("begin").click();
  await expect(resting).toHaveCount(4);
  await expect(page.getByTestId("undo")).toBeDisabled();
  await press("grain", 3, 7);
  await plays("grain", true);
  await plays("melody", false);
  await expect(resting).toHaveCount(0);

  // The tune everyone knows comes with all its instruments.
  await press("bright", 1, 9);
  await press("low", 5, 13);
  await page.getByTestId("famous").click();
  for (const player of ["grain", "melody"]) await plays(player, true);
});

test("a piece is drawn gesture after gesture, found again later, and leaves as the music of a game", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-blank").click();
  const undo = page.getByTestId("undo");
  await expect(undo).toBeDisabled();

  await page.getByTestId("gesture-journey").click();
  await page.getByTestId("stop-2").click();
  await page.getByTestId("island-5").click();
  await expect(undo).toBeEnabled();

  await page.getByTestId("gesture-theme").click();
  const heights = () => page.locator("[data-testid^=note-]").evaluateAll((notes) => notes.map((note) => note.getAttribute("aria-valuenow")));
  const flat = await heights();
  const stage = (await page.locator(".stage").boundingBox())!;
  await draw(page, [stage.x + 60, stage.y + 420], [stage.x + stage.width * 0.6, stage.y + 160], [stage.x + stage.width - 40, stage.y + 330]);
  const drawn = await heights();
  expect(new Set(drawn).size).toBeGreaterThan(2);
  await undo.click();
  expect(await heights()).toEqual(flat);
  await page.getByTestId("redo").click();
  expect(await heights()).toEqual(drawn);

  await page.getByTestId("gesture-wheel").click();
  await page.getByTestId("ring-low").click();
  await page.getByTestId("step-9").press("Enter");
  await expect(page.getByTestId("step-9")).toBeChecked();

  await page.getByTestId("gesture-loop").click();
  await page.getByTestId("piece-name").fill("Forêt d'été");
  await page.goto("/studio/#/compose");
  await page.reload();
  await page.getByTestId("my-piece").click();
  await page.getByTestId("gesture-theme").click();
  expect(await heights()).toEqual(drawn);

  await page.getByTestId("gesture-loop").click();
  await expect(page.getByTestId("piece-name")).toHaveValue("Forêt d'été");
  const download = page.waitForEvent("download", { timeout: 90_000 });
  await page.getByTestId("take-kit").click();
  const kit = await download;
  expect(kit.suggestedFilename()).toBe("foret-d-ete-kit.zip");
  const names = (await readFile(await kit.path())).toString("latin1");
  for (const file of ["loop.wav", "layers/1-", "cues/victory.wav", "music.json", "music.mid", "museeka-music.js", "CREDITS.txt"]) expect(names).toContain(`foret-d-ete/${file}`);
});

test("a rhythm tapped with one finger becomes the rhythm of the theme", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-blank").click();
  await page.getByTestId("gesture-theme").click();
  await page.getByTestId("tap").click();
  const pad = page.getByTestId("tap-pad");
  await expect(pad).toBeVisible();
  // The page is told when each tap came, whatever the speed of the machine.
  await pad.locator("button").first().evaluate((button) => {
    const start = performance.now();
    for (const beat of [0, 2, 3, 4, 6]) {
      const tap = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, isPrimary: true });
      Object.defineProperty(tap, "timeStamp", { value: start + beat * 600 });
      button.dispatchEvent(tap);
    }
  });
  await page.getByTestId("ear-done").click();
  await expect(pad).toHaveCount(0);
  const landings = page.locator("[data-testid^=landing-]");
  expect(await landings.evaluateAll((all) => all.map((landing) => Number(landing.getAttribute("aria-valuenow"))))).toEqual([8, 12, 16, 24]);
});

for (const [width, height] of [[320, 568], [667, 375]]) {
  test(`on a screen of ${width} by ${height}, every hop of a theme stays within reach of a finger`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/studio/#/learn/rhythm");
    await page.getByTestId("begin").click();
    const hops = page.locator("[data-testid^=hop-]");
    const before = await hops.count();
    await hops.first().click();
    await expect(hops).toHaveCount(before + 1);
    await hops.last().click();
    await expect(hops).toHaveCount(before + 2);
  });
}

test("a second finger on a drawing does not take over from the first", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-blank").click();
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...fingers: Point[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: fingers.map(([x, y], id) => ({ x, y, id })) });
  const light = () => page.getByTestId("sun").getAttribute("aria-valuetext");
  const [x, y] = await middle(page.locator(".sky .disc"));
  await page.waitForTimeout(400); // the end of a double click would not count
  const before = await light();
  await touch("touchStart", [x, y]);
  await touch("touchMove", [x, y + 160]);
  await expect.poll(light).not.toBe(before);
  const drawn = await light();
  await touch("touchStart", [x, y + 160], [x + 200, y]);
  await touch("touchMove", [x, y + 160], [x + 260, y - 20]);
  await touch("touchEnd");
  expect(await light()).toBe(drawn);
  await page.getByTestId("undo").click();
  expect(await light()).toBe(before);
});

test("with a keyboard alone, each gesture starts from its title, and a note that goes leaves its place to another", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-forest").press("Enter");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toBeFocused();
  await page.getByTestId("next").press("Enter");
  await expect(page.getByTestId("stop-1")).toBeVisible();
  await expect(title).toBeFocused();
  await page.getByTestId("gesture-theme").press("Enter");
  const notes = page.locator("[data-testid^=note-]");
  const before = await notes.count();
  await notes.last().press("Delete");
  await expect(notes).toHaveCount(before - 1);
  await expect(notes.last()).toBeFocused();
});

test("a piece opened from a file shows up at once, and never takes the place of newer work", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-cave").click();
  await page.getByTestId("gesture-loop").click();
  const download = page.waitForEvent("download");
  await page.getByTestId("take-file").click();
  const file = await (await download).path();
  await page.getByTestId("piece-name").fill("Plus tard");
  await page.goto("/studio/#/compose");
  await page.getByTestId("open-piece").setInputFiles(file);
  await expect(page.getByTestId("composer")).toBeVisible();
  await page.goto("/studio/#/compose");
  await expect(page.getByTestId("my-piece")).toHaveCount(2);
  await expect(page.getByTestId("my-piece").filter({ hasText: "Plus tard" })).toBeVisible();

  // An address whose piece is gone waits for its file.
  const { id } = JSON.parse(await readFile(file, "utf8")) as { id: string };
  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await page.goto(`/studio/#/compose/${id}`);
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByTestId("open-piece").setInputFiles(file);
  await expect(page.getByTestId("composer")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a piece composed in the Studio grows into an island that sings every note", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-cave").click();
  await page.getByTestId("gesture-loop").click();
  await page.getByTestId("to-island").click();
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
});

test("land sculpted in the Studio carries the next island", async ({ page }) => {
  await page.goto("/studio/#/scene");
  const stage = page.getByTestId("land-stage");
  await expect(stage.locator("canvas")).toBeVisible();
  const { x, y, width, height } = (await stage.boundingBox())!;
  await page.mouse.move(x + width * 0.45, y + height * 0.62);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.55, y + height * 0.62, { steps: 20 });
  await page.mouse.up();
  await expect(page.getByTestId("undo")).toBeVisible();
  await page.getByTestId("grow-here").click();
  await expect(page.getByTestId("own-land")).toBeChecked();
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
});

test("sounds that failed to load can be asked for again", async ({ page }) => {
  let offline = true;
  let fetched = 0;
  await page.route(
    (url) => url.pathname.endsWith(".mp3") && !url.search,
    (route) => {
      if (offline) return route.abort();
      fetched += 1;
      return route.continue();
    }
  );
  await page.goto("/studio/#/instruments");
  await page.getByTestId("listen-cello").click();
  await expect(page.getByRole("alert")).toBeVisible();
  offline = false;
  await page.getByTestId("listen-cello").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect.poll(() => fetched).toBe(10);
});
