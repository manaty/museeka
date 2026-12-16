import { expect, test, type Page } from "@playwright/test";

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
  await page.goto("/");
  const startButton = page.getByTestId("start-button");
  await expect(startButton).toBeEnabled({ timeout: 45_000 });
  await startButton.click();
  await expect(page.getByTestId("player")).toBeVisible();
}

test("public demo plays, and stones sing", async ({ page }) => {
  await startDemo(page);
  await expect(page.getByTestId("play-toggle")).toHaveAccessibleName(/pause/i, { timeout: 10_000 });
  await expect(page.locator(".sung span").first()).toBeAttached({ timeout: 20_000 });
  await expectCanvasHasVariedPixels(page, "demo-canvas-host");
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
  await page.getByTestId("seek").evaluate((element: HTMLInputElement) => {
    element.value = String(Number(element.max) - 1);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.getByTestId("finale")).toBeVisible({ timeout: 20_000 });
  await page.getByTestId("finale-next").click();
  await expect(page.getByTestId("track-button")).toContainText("Canon");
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
  await expect(page.getByTestId("spatial-fold-panel")).toContainText("ancres pitch");
  await expect(page.getByTestId("fold-timeline")).toBeVisible();
  await page.getByTestId("add-object").click();
  await expect(page.getByTestId("object-inspector")).toBeVisible();
  await expect(page.getByTestId("export-json")).toBeVisible();
});
