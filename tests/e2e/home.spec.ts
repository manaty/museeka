import { expect, test, type Page } from "@playwright/test";
import { dream, FIRST, grow } from "../../src/home/tune";
import { onInstruments } from "./instruments";

type Point = [x: number, y: number];

const door = (page: Page, id: string) => page.getByTestId(`door-${id}`);
const listen = (page: Page) => page.getByTestId("listen");
/** What the piece in the Composer is called. */
const nameOf = async (page: Page) => {
  await page.getByTestId("gesture-loop").click();
  return page.getByTestId("piece-name").inputValue();
};
const kept = (page: Page) => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("museeka.studio.pieces.v1") ?? "{}")));
/** A piece, as the Composer keeps it. */
const pieceOf = (name: string) => ({ ...grow(FIRST, dream(FIRST)), name });
const keepPiece = (piece: ReturnType<typeof pieceOf>) => localStorage.setItem("museeka.studio.pieces.v1", JSON.stringify({ [piece.id]: piece }));
/** As when a browser shows again a page it had kept in its memory. */
const comeBack = (page: Page) => page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));

/** Points of the sky, from shares of the line's own room. */
async function inSky(page: Page, ...shares: Point[]): Promise<Point[]> {
  const { x, y, width, height } = (await page.getByTestId("line").boundingBox())!;
  return shares.map(([across, down]) => [x + width * across, y + height * down]);
}

/** Draws a line in the sky with the mouse, without letting go. */
async function draw(page: Page, ...shares: Point[]) {
  const [start, ...others] = await inSky(page, ...shares);
  await page.mouse.move(...start);
  await page.mouse.down();
  for (const point of others) await page.mouse.move(...point, { steps: 14 });
  await page.mouse.up();
}

test("a line drawn in the sky becomes a music that follows its visitor, and is kept only once they go through a door", async ({ page }) => {
  await page.goto("/");
  await expect(door(page, "compose")).toHaveAttribute("href", "/studio/#/compose");
  await draw(page, [0.12, 0.9], [0.5, 0.1], [0.9, 0.7]);
  await expect(listen(page)).toHaveText("Pause");
  await expect(door(page, "compose")).toHaveAttribute("href", /#\/compose\/piece_/);
  const drawn = await door(page, "compose").getAttribute("href");

  // Chance draws too: it is another piece.
  await page.getByTestId("another").click();
  await expect(door(page, "compose")).not.toHaveAttribute("href", drawn!);
  const id = (await door(page, "compose").getAttribute("href"))!.split("/").at(-1)!;
  await expect(door(page, "world")).toHaveAttribute("href", `/studio/#/world/${id}`);
  expect(await kept(page)).toEqual([]);

  await door(page, "compose").click();
  expect(await nameOf(page)).toBe("My line");
  expect(await kept(page)).toEqual([id]);

  // It waits in the sky, and behind the other doors.
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("“My line”");
  await door(page, "world").click();
  await expect(page.getByTestId("land")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/world/${id}$`));
  await page.goto("/");
  await page.getByTestId("grow-island").click();
  const chosen = page.getByTestId("song-choices").getByRole("listitem").filter({ has: page.locator("input:checked") });
  await expect(chosen).toHaveText(/My line/);
});

test("nothing has to come from the network before the sky sings", async ({ page }) => {
  const asked: string[] = [];
  await onInstruments(page, async (route) => {
    asked.push(route.request().url());
    await route.continue();
  });
  await page.goto("/");
  await listen(page).click();
  await expect(listen(page)).toHaveText("Pause");
  // Standing at a door brings its instrument forward: it is there already.
  for (const id of ["learn", "genres", "compose", "world", "midi", "island"]) await door(page, id).hover();
  await page.waitForTimeout(1000);
  expect(asked).toEqual([]);
  await listen(page).click();
  await expect(listen(page)).toHaveText("Listen");
});

/** Makes a browser that lets no sound out before a click, as on a tablet where a line was only drawn. */
const hush = (page: Page) =>
  page.addInitScript(() => {
    let clicked = false;
    addEventListener("click", () => (clicked = true), true);
    const { resume } = AudioContext.prototype;
    AudioContext.prototype.resume = function () {
      return clicked ? resume.call(this) : this.suspend();
    };
    const Real = AudioContext;
    window.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        if (!clicked) void this.suspend();
      }
    };
  });

test("a browser that wants a click before any sound gets a button that asks for it", async ({ page }) => {
  await hush(page);
  await page.goto("/");
  await draw(page, [0.12, 0.2], [0.9, 0.8]);
  await expect(page.getByRole("status")).toContainText("Tap “Listen”");
  await expect(listen(page)).toHaveText("Listen");
  await listen(page).click();
  await expect(listen(page)).toHaveText("Pause");
  await expect(page.getByRole("status")).toContainText("step into it");
});

test("a browser that is slow to let the sound out is not taken for one that refuses it, even by someone in a hurry", async ({ page }) => {
  await page.addInitScript(() => {
    const born = new WeakMap<BaseAudioContext, number>();
    const { get } = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "state")!;
    Object.defineProperty(BaseAudioContext.prototype, "state", {
      get(this: BaseAudioContext) {
        if (!born.has(this)) born.set(this, performance.now());
        return performance.now() - born.get(this)! < 500 ? "suspended" : get!.call(this);
      }
    });
  });
  await page.goto("/");
  await page.getByTestId("another").click();
  await page.waitForTimeout(400);
  await page.getByTestId("another").click();
  await page.waitForTimeout(1500);
  await expect(listen(page)).toHaveText("Pause");
  await expect(page.getByRole("status")).toContainText("step into it");
});

test("a door opened in another tab keeps the line too, and the page comes back to it", async ({ page, context }) => {
  await hush(page);
  await page.goto("/");
  await draw(page, [0.12, 0.2], [0.9, 0.8]);
  await expect(page.getByRole("status")).toContainText("Tap “Listen”");
  const opened = context.waitForEvent("page");
  await door(page, "compose").click({ button: "middle" });
  expect(await nameOf(await opened)).toBe("My line");
  await comeBack(page);
  await expect(page.getByRole("status")).toContainText("“My line”");
});

test("a line follows through the links of the other tools too, and stays in the sky of whoever comes back without it", async ({ page }) => {
  await page.goto("/");
  await draw(page, [0.12, 0.2], [0.9, 0.8]);
  const drawn = await door(page, "compose").getAttribute("href");
  await comeBack(page);
  await expect(door(page, "compose")).toHaveAttribute("href", drawn!);
  expect(await kept(page)).toEqual([]);
  await page.getByTestId("tool-music").click();
  await expect(page.getByTestId("song-choices")).toContainText("My line");
});

test("where nothing can be kept, a door says that the line will not follow, and opens the second time", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("", "QuotaExceededError");
    };
  });
  await page.goto("/");
  await draw(page, [0.12, 0.2], [0.9, 0.8]);
  await door(page, "world").click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("no room to keep your line");
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(alert).toHaveCSS("background-color", /^rgb\(/); // the doors under it do not show through
  await expect(page.getByRole("status")).not.toContainText("Carry on with it");
  await expect(door(page, "world")).toHaveAttribute("href", "/studio/#/world");

  // Another line deserves another try.
  await page.getByTestId("another").click();
  await expect(alert).toHaveCount(0);
  await page.getByTestId("tool-instruments").click();
  await expect(alert).toBeInViewport({ ratio: 1 });
  await door(page, "learn").click();
  await expect(page.getByTestId("lessons")).toBeVisible();
});

test("what is done in another window shows in the sky, unless its visitor is busy there", async ({ page, context }) => {
  const [first, second] = ["Morning", "Evening"].map(pieceOf);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const other = await context.newPage();
  await other.goto("/");
  await other.evaluate(keepPiece, first);
  await expect(page.getByRole("status")).toContainText("“Morning”");
  const lessons = () => door(page, "learn").locator("canvas").evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const before = await lessons();
  await other.evaluate(() => localStorage.setItem("museeka.studio.lessons.v1", '["light", "journey"]'));
  await expect.poll(lessons).not.toBe(before);

  await listen(page).click();
  await expect(listen(page)).toHaveText("Pause");
  await other.evaluate(keepPiece, second);
  await page.waitForTimeout(300);
  await expect(page.getByRole("status")).toContainText("“Morning”");
});

test("whoever has an island finds it behind its door, and ours beside it", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("public-island")).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem("museeka.studio.island.v1", "{}"));
  await page.reload();
  await expect(door(page, "island")).toHaveAttribute("href", "/island/?island=mine");
  await expect(page.getByTestId("grow-island")).toHaveCount(0);
  await expect(page.getByTestId("public-island")).toHaveAttribute("href", "/island/");
  await page.getByTestId("another").click();
  await expect(page.getByTestId("grow-island")).toHaveAttribute("href", /#\/music\/piece_/);
});

test("a palm beside the pen does not take the line away", async ({ page }) => {
  await page.goto("/");
  const [start, middle, end] = await inSky(page, [0.12, 0.9], [0.5, 0.1], [0.9, 0.7]);
  await page.mouse.move(...start);
  await page.mouse.down();
  await page.mouse.move(...middle, { steps: 14 });
  await page.getByTestId("line").dispatchEvent("pointercancel", { pointerId: 99, pointerType: "touch" });
  await page.mouse.move(...end, { steps: 14 });
  await page.mouse.up();
  await expect(page.getByRole("status")).toContainText("step into it");
});

test("whoever zooms in sees better", async ({ page }) => {
  await page.goto("/");
  const dots = () => page.locator(".sky").evaluate((canvas: HTMLCanvasElement) => Math.round((10 * canvas.width) / canvas.clientWidth) / 10);
  await expect.poll(dots).toBe(1);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
  await expect.poll(dots).toBe(1.5);
});

test("the old addresses of the island and of the Studio still lead somewhere", async ({ page }) => {
  for (const [old, now] of [["/?island=mine", "/island/?island=mine"], ["/?debug", "/island/?debug"], ["/studio/", "/"], ["/studio/#/nowhere", "/"]]) {
    await page.goto(old);
    await expect.poll(() => page.evaluate(() => location.pathname + location.search), old).toBe(now);
  }
  await expect(listen(page)).toBeVisible();
});

test("with a keyboard alone, one listens, asks for another line and goes through a door", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(listen(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(listen(page)).toHaveText("Pause");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(page.getByRole("status")).toContainText("step into it");
  for (const id of ["learn", "genres", "compose"]) {
    await page.keyboard.press("Tab");
    await expect(door(page, id)).toBeFocused();
  }
  for (const id of ["door-world", "door-midi", "door-island", "grow-island"]) await page.keyboard.press("Tab").then(() => expect(page.getByTestId(id)).toBeFocused());
  await expect(page.getByTestId("grow-island")).toHaveCSS("outline-style", "solid"); // one sees where one is
  await door(page, "compose").focus();
  await page.keyboard.press("Enter");
  expect(await nameOf(page)).toBe("My line");
});

test("whoever asks for less motion finds an evening that keeps still, until they listen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  /** How many pictures change by themselves in a moment. */
  const moving = async () => {
    const look = () => page.locator("canvas").evaluateAll((all) => all.map((canvas) => (canvas as HTMLCanvasElement).toDataURL()));
    const before = await look();
    await page.waitForTimeout(400);
    const after = await look();
    return after.filter((picture, index) => picture !== before[index]).length;
  };
  // Its lights settle first.
  await expect.poll(moving, { timeout: 30_000 }).toBe(0);
  await listen(page).click();
  await expect.poll(moving).toBeGreaterThan(3);
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("every tool opens at its top, fits the screen and leads back to the same place", async ({ page }) => {
    test.slow(); // fourteen pages
    await page.goto("/");
    const scrolled = () => page.evaluate(() => Math.round(window.scrollY));
    const tools = page.locator("[data-testid^=door-], [data-testid^=tool-]");
    await expect(tools).toHaveCount(14);
    for (const id of await tools.evaluateAll((all) => all.map((tool) => tool.getAttribute("data-testid")!))) {
      const tool = page.getByTestId(id);
      await tool.scrollIntoViewIfNeeded();
      const place = await scrolled();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(390);
      await tool.click();
      await expect(tool).toHaveCount(0);
      await expect.poll(scrolled, id).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), id).toBeLessThanOrEqual(390);
      await page.goBack();
      await expect(tool).toBeVisible();
      await expect.poll(scrolled, id).toBe(place);
    }
  });

  test("no door is empty, even far below", async ({ page }) => {
    await page.goto("/");
    const painted = () =>
      page.locator(".door canvas").evaluateAll((all) =>
        all.filter((canvas) => {
          const { width, height } = canvas as HTMLCanvasElement;
          const dots = new Uint32Array((canvas as HTMLCanvasElement).getContext("2d")!.getImageData(0, 0, width, height).data.buffer);
          return new Set(dots).size > 50;
        }).length
      );
    await expect.poll(painted).toBe(6);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("a finger draws in every direction, and a tap moves one note", async ({ page }) => {
    await page.goto("/");
    const session = await page.context().newCDPSession(page);
    const finger = async (...shares: Point[]) => {
      const points = await inSky(page, ...shares);
      for (const [index, [x, y]] of points.entries()) await session.send("Input.dispatchTouchEvent", { type: index ? "touchMove" : "touchStart", touchPoints: [{ x, y }] });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    // Straight up, as if to scroll.
    await finger(...Array.from({ length: 12 }, (_, step): Point => [0.3 + step * 0.01, 0.95 - step * 0.08]));
    await expect(page.getByRole("status")).toContainText("step into it");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const before = await door(page, "compose").getAttribute("href");
    await finger([0.8, 0.1]);
    await expect(door(page, "compose")).not.toHaveAttribute("href", before!);
  });

  test("a piece whose name has no space keeps its line, its buttons and its doors on the screen", async ({ page }) => {
    await page.addInitScript(keepPiece, pieceOf("M".repeat(80)));
    await page.goto("/");
    const about = page.getByRole("status");
    await expect(about).toContainText("MMM");
    expect(await about.evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)).toBe(0);
    await expect(page.getByTestId("another")).toBeInViewport({ ratio: 1 });
    expect((await page.getByTestId("line").boundingBox())!.width).toBe(390);
    await expect(door(page, "learn").locator("canvas")).toBeInViewport();
  });
});

test.describe("on the smallest phone, in French", () => {
  test.use({ hasTouch: true, isMobile: true, locale: "fr-FR", viewport: { width: 320, height: 568 } });

  test("both buttons stand whole in the middle of the screen", async ({ page }) => {
    await page.goto("/");
    const [left, right] = [(await listen(page).boundingBox())!.x, await page.getByTestId("another").boundingBox().then((box) => 320 - box!.x - box!.width)];
    expect(Math.min(left, right)).toBeGreaterThan(4);
    expect(Math.abs(left - right)).toBeLessThan(2);
  });
});

test.describe("on a screen with many dots", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

  test("no picture has to be set up again each time it is painted", async ({ page }) => {
    await page.addInitScript(() => {
      const counter = Object.assign(window, { set: 0 });
      const height = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "height")!;
      Object.defineProperty(HTMLCanvasElement.prototype, "height", {
        ...height,
        set(value) {
          counter.set++;
          height.set!.call(this, value);
        }
      });
    });
    await page.goto("/");
    await page.waitForTimeout(1500);
    const count = () => page.evaluate(() => (window as unknown as { set: number }).set);
    const before = await count();
    await page.waitForTimeout(1500);
    expect((await count()) - before).toBeLessThan(20); // all of them may change once, for a slow machine
  });
});
