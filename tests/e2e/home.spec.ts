import { expect, test, type Page } from "@playwright/test";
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
  await expect(page.getByRole("status")).toContainText("follows you");
});

test("a door opened in another tab keeps the line too, and the page comes back to it", async ({ page, context }) => {
  await hush(page);
  await page.goto("/");
  await draw(page, [0.12, 0.2], [0.9, 0.8]);
  await expect(page.getByRole("status")).toContainText("Tap “Listen”");
  const opened = context.waitForEvent("page");
  await door(page, "compose").click({ button: "middle" });
  expect(await nameOf(await opened)).toBe("My line");
  // As when a browser shows again a page it had kept in memory.
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(page.getByRole("status")).toContainText("“My line”");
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
  await expect(page.getByRole("status")).toContainText("follows you");
  for (const id of ["learn", "genres", "compose"]) {
    await page.keyboard.press("Tab");
    await expect(door(page, id)).toBeFocused();
  }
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
    await expect(page.getByRole("status")).toContainText("follows you");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const before = await door(page, "compose").getAttribute("href");
    await finger([0.8, 0.1]);
    await expect(door(page, "compose")).not.toHaveAttribute("href", before!);
  });
});
