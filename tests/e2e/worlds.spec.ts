import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

type Point = [x: number, y: number];

/** Where a handle of the land is, once the land has come to rest. */
async function place(locator: Locator): Promise<Point> {
  const read = () =>
    locator.evaluate((node) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      const land = node.closest("[data-testid=land]")?.getBoundingClientRect();
      const [across, down] = [x + width / 2, y + height / 2];
      // What the land does not show yet is held at the edge of the picture: it is still on its way.
      return { across, down, coming: !!land && (across < land.left + 1 || across > land.right - 1) };
    });
  let before = await read();
  await expect
    .poll(async () => {
      await locator.page().waitForTimeout(100); // two looks at the same image would say nothing
      const now = await read();
      const moved = now.coming ? Infinity : Math.hypot(now.across - before.across, now.down - before.down);
      before = now;
      return moved;
    }, { intervals: [200] })
    .toBeLessThan(0.5);
  return [before.across, before.down];
}

/** Takes a handle with the mouse, by its middle or beside it, and leads it somewhere in one go. */
async function drag(page: Page, id: string, by: Point, beside: Point = [0, 0]) {
  const middle = await place(page.getByTestId(id));
  const [x, y] = [middle[0] + beside[0], middle[1] + beside[1]];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by[0], y + by[1], { steps: 8 });
  await page.mouse.up();
}

/** The two presses of a double click. A hand does not wait for a page that is slow to answer the first. */
async function twice(page: Page, at: Point) {
  await page.mouse.move(...at);
  const presses: Array<Promise<void>> = [];
  for (const clickCount of [1, 2]) {
    presses.push(page.mouse.down({ clickCount }), page.mouse.up({ clickCount }));
    await page.waitForTimeout(150);
  }
  await Promise.all(presses);
}

const value = (page: Page, id: string) => page.getByTestId(id).getAttribute("aria-valuenow");
const spoken = (page: Page, id: string) => page.getByTestId(id).getAttribute("aria-valuetext");
const gesture = (page: Page) => page.getByTestId("composer").getAttribute("data-gesture");

/** Opens a world, in silence. */
async function enter(page: Page, id: string) {
  await page.goto("/studio/#/world");
  await page.getByTestId(id).click();
  await expect(page.getByTestId("land")).toBeVisible();
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i);
  await page.getByTestId("play").click();
}

test("everything in a world is changed where it is, and each change is undone at once", async ({ page }) => {
  await enter(page, "scene-ocean");
  await expect(page).toHaveURL(/#\/world\/.+/);
  const undo = page.getByTestId("undo");
  await expect(undo).toBeDisabled();
  const moves: Array<[id: string, by: Point, beside?: Point]> = [
    ["hill-2", [0, -60]],
    ["bird-1", [0, -40]],
    ["land-water", [0, -30]],
    ["land-wheel", [-24, 60], [24, 0]], // a wheel is held by its rim
    ["land-sun", [-60, 40]]
  ];
  for (const [id, by, beside] of moves) {
    const before = await spoken(page, id);
    await drag(page, id, by, beside);
    expect(await spoken(page, id), id).not.toBe(before);
    expect(await gesture(page), id).toBeNull();
    await undo.click();
    expect(await spoken(page, id), id).toBe(before);
    await expect(undo, id).toBeDisabled();
  }
});

test("what is touched in a world comes closer, and the whole of it is one key away", async ({ page }) => {
  await enter(page, "scene-village");
  for (const [id, near] of [["hill-2", "journey"], ["bird-2", "theme"], ["land-water", "tide"], ["land-wheel", "wheel"], ["land-sun", "light"]]) {
    await page.mouse.click(...(await place(page.getByTestId(id))));
    await expect.poll(() => gesture(page), id).toBe(near);
    await expect(page.locator(".panel")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect.poll(() => gesture(page), id).toBeNull();
  }
});

test("the second half of a double click is not meant for what has just appeared under it", async ({ page }) => {
  await enter(page, "scene-ocean");
  await twice(page, await place(page.getByTestId("gesture-light"))); // the bar slides to make room for the panel
  await page.waitForTimeout(300);
  expect(await gesture(page)).toBe("light");
  await page.getByTestId("gesture-land").click();
  await expect.poll(() => gesture(page)).toBeNull();
  await twice(page, await place(page.getByTestId("bird-3")));
  await expect.poll(() => gesture(page)).toBe("theme");
  await expect(page.getByTestId("undo")).toBeDisabled();
  // Whoever presses again later is heard.
  await page.getByTestId("next").click();
  await page.waitForTimeout(600);
  await page.getByTestId("next").click();
  await expect.poll(() => gesture(page)).toBe("wheel");
  await page.keyboard.press("Escape");

  // The list of worlds stays open, and the land under it is left alone once it closes.
  await twice(page, await place(page.getByTestId("worlds")));
  await page.waitForTimeout(300);
  await expect(page.getByTestId("to-forest")).toBeVisible();
  await twice(page, await place(page.getByTestId("to-forest")));
  await expect(page.getByTestId("to-forest")).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await gesture(page)).toBeNull();
});

test("a key held down on the button that completes a piece does not take it away", async ({ page }) => {
  await enter(page, "blank-forest");
  await page.getByTestId("grow").focus();
  for (let index = 0; index < 20; index++) {
    await page.keyboard.down("Enter"); // all but the first are repeated
    await page.waitForTimeout(40);
  }
  await page.keyboard.up("Enter");
  await expect(page.getByTestId("take")).toBeFocused();
  expect(await gesture(page)).toBeNull();
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter");
  await expect.poll(() => gesture(page)).toBe("loop");
});

test("whoever touches the water hears the music from there, and the eye goes with it", async ({ page }) => {
  await enter(page, "scene-ocean");
  const [water, play] = [page.getByTestId("land-water"), page.getByTestId("play")];
  await page.getByTestId("gesture-tide").click();
  for (const [passage, playing] of [[2, false], [3, true]] as const) {
    await page.getByTestId(`go-${passage}`).click();
    const [x, y] = await place(water);
    if (playing) await play.click();
    // Two bars earlier, the passage before comes to its end: its pole stands far behind, and stays out of sight.
    await page.mouse.click(x - 200, y - 60);
    await expect(page.getByTestId(`go-${passage - 1}`)).toHaveAttribute("aria-current", "true");
    await expect(play).toHaveAccessibleName(/pause/i);
    await page.waitForTimeout(1200);
    expect((await water.boundingBox())!.x).toBeLessThan(20);
    await play.click();
  }
});

test("the sky has the light of the passage in sight, whatever has the keyboard", async ({ page }) => {
  await enter(page, "scene-ocean");
  const sun = page.getByTestId("land-sun");
  const light = (await spoken(page, "land-sun"))!;
  await page.getByTestId("land-wheel").focus();
  await page.mouse.move(640, 200);
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 600);
      return sun.getAttribute("aria-valuetext");
    }, { intervals: [150] })
    .not.toBe(light);
  await expect(page.getByTestId("land-wheel")).toBeFocused();
});

test("a world with nothing in it grows whole by itself, changes its setting, then leaves with its owner", async ({ page }) => {
  await enter(page, "blank-forest");
  await expect(page.locator("[data-testid^=go-]")).toHaveCount(1);
  await page.getByTestId("grow").press("Enter");
  await expect(page.getByTestId("grow")).toHaveCount(0);
  await expect(page.getByTestId("take")).toBeFocused();
  const passages = page.locator("[data-testid^=go-]");
  await expect.poll(() => passages.count()).toBeGreaterThan(2);
  const hills = await spoken(page, "hill-1");

  await page.getByTestId("worlds").click();
  await expect(page.getByTestId("to-forest")).toHaveAttribute("aria-current", "true");
  await page.getByTestId("to-arcade").click();
  await expect(page.getByTestId("to-arcade")).toHaveCount(0);
  expect(await spoken(page, "hill-1")).toBe(hills);
  await page.getByTestId("worlds").click();
  await expect(page.getByTestId("to-arcade")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Escape");

  await page.getByTestId("take").click();
  await expect.poll(() => gesture(page)).toBe("loop");
  await expect(page.getByTestId("take-kit")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByTestId("take-midi").click();
  const file = await readFile(await (await download).path());
  expect(file.toString("latin1", 0, 4)).toBe("MThd");
  expect(file.length).toBeGreaterThan(1000);
});

test("the list of worlds keeps what is done over it, and a press beside only closes it", async ({ page }) => {
  await enter(page, "scene-ocean");
  const title = page.getByRole("heading", { level: 1 });
  const name = await title.textContent();
  const list = page.locator(".elsewhere");
  const open = () => list.evaluate((element) => element.matches(":popover-open"));
  await page.getByTestId("worlds").click();
  await expect(page.getByTestId("to-forest")).toBeVisible();
  const { x, y, width, height } = (await list.boundingBox())!;
  await page.mouse.move(x + 8, y + height * 0.6);
  await page.mouse.down();
  await page.mouse.move(x + 8, y + 20, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, 300);
  expect(await open()).toBe(true);
  await twice(page, [x - 60, y + height * 0.5]);
  await expect.poll(open).toBe(false);
  await page.waitForTimeout(300);
  expect(await gesture(page)).toBeNull();
  await expect(page.getByTestId("undo")).toBeDisabled();
  expect(width).toBeGreaterThan(300);

  // A piece that bears the name of its world takes that of the next one.
  await page.getByTestId("worlds").click();
  await page.getByTestId("to-forest").click();
  await expect(title).not.toHaveText(name!);
  await page.getByTestId("undo").click();
  await expect(title).toHaveText(name!);
});

test("a browser that can keep nothing more says so over the whole land", async ({ page }) => {
  await enter(page, "scene-ocean");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await drag(page, "hill-2", [0, -60]);
  await expect(page.getByRole("alert")).toBeVisible();
  expect(await gesture(page)).toBeNull();
});

test("a little planet turns, whatever is under the hand", async ({ page }) => {
  await enter(page, "scene-village");
  await page.getByTestId("gesture-loop").click();
  const [x, y] = await place(page.getByTestId("land-wheel"));
  const rhythm = await spoken(page, "land-wheel");
  const planet = page.locator(".planet");
  const before = await planet.getAttribute("aria-valuenow");
  await page.mouse.move(x, y - 60);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 8 });
  await page.mouse.up();
  await expect(planet).not.toHaveAttribute("aria-valuenow", before!);
  expect(await spoken(page, "land-wheel")).toBe(rhythm);
  await expect(page.getByTestId("undo")).toBeDisabled();
  expect(await gesture(page)).toBe("loop");
});

test("what has grown can be undone from its last passage, and the land goes on", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", ({ message }) => errors.push(message));
  await enter(page, "blank-ocean");
  const before = await spoken(page, "hill-2");
  const passages = page.locator("[data-testid^=go-]");
  await page.getByTestId("grow").click();
  await expect.poll(() => passages.count()).toBeGreaterThan(2);
  await passages.last().click();
  await expect(passages.last()).toHaveAttribute("aria-current", "true");
  await page.getByTestId("undo").click();
  await expect(passages).toHaveCount(1);
  await expect(passages).toHaveAttribute("aria-current", "true");
  expect(await spoken(page, "hill-2")).toBe(before);
  await drag(page, "hill-2", [0, -40]);
  expect(await spoken(page, "hill-2")).not.toBe(before);

  // The eye goes back with the keyboard, to the water of the passage before.
  await page.getByTestId("grow").click();
  await expect.poll(() => passages.count()).toBeGreaterThan(2);
  const count = await passages.count();
  await page.getByTestId("gesture-tide").click();
  await passages.last().click();
  await page.getByTestId("repeat").click();
  await expect(passages).toHaveCount(count + 1);
  await page.keyboard.press("Escape");
  await expect.poll(() => gesture(page)).toBeNull();
  await passages.last().click();
  await expect(passages.last()).toHaveAttribute("aria-current", "true");
  await page.getByTestId("land-water").focus();
  await page.keyboard.press("Control+z");
  await expect(passages).toHaveCount(count);
  await expect(passages.last()).toHaveAttribute("aria-current", "true");
  expect(errors).toEqual([]);
});

test("the same piece is a world, or seven drawings", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-cave").click();
  await expect(page.locator(".sky .disc")).toBeVisible();
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i);
  await page.getByTestId("play").click();
  const light = await page.getByTestId("sun").getAttribute("aria-valuetext");
  await page.getByTestId("gesture-land").click();
  await expect(page.getByTestId("land")).toBeVisible();
  expect(page.url()).toMatch(/#\/world\/.+/);
  await page.getByTestId("gesture-light").click();
  expect(light).toContain((await spoken(page, "land-sun"))!.split(",")[0]);
  await page.goBack();
  await expect(page.locator(".sky .disc")).toBeVisible();
  await expect(page.getByTestId("land")).toHaveCount(0);

  // One goes on with the same part, on one side and on the other.
  const part = page.locator("input[name=section][value='1']");
  const second = page.locator("[data-testid^=go-][aria-current]");
  await part.check({ force: true });
  await page.getByTestId("gesture-land").click();
  await expect(second).toHaveAccessibleName(/B$/);
  await page.getByTestId("worlds").click();
  await page.getByTestId("to-drawings").click();
  await expect(page.locator(".sky .disc")).toBeVisible();
  expect(page.url()).toMatch(/#\/compose\/.+/);
  await expect(part).toBeChecked();

  // A hand that was pulling a hill when the land went away holds nothing any more.
  await page.getByTestId("gesture-land").click();
  const [x, y] = await place(page.getByTestId("hill-2"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 60, { steps: 6 });
  await page.evaluate(() => (location.hash = location.hash.replace("world", "compose")));
  await expect(page.locator(".sky .disc")).toBeVisible();
  await page.mouse.up();
  await page.getByTestId("undo").click();
  await expect(page.getByTestId("undo")).toBeDisabled();
});

test("with a keyboard alone, one goes from hill to hill, moves them, and comes closer", async ({ page }) => {
  await enter(page, "scene-peaks");
  const hill = (index: number) => page.getByTestId(`hill-${index}`);
  await hill(1).focus();
  await page.keyboard.press("ArrowRight");
  await expect(hill(2)).toBeFocused();
  const before = Number(await value(page, "hill-2"));
  const way = before > 5 ? ["ArrowDown", -1] as const : ["ArrowUp", 1] as const;
  await page.keyboard.press(way[0]);
  await page.keyboard.press(way[0]);
  expect(Number(await value(page, "hill-2"))).toBe(before + 2 * way[1]);
  await page.getByTestId("undo").click();
  expect(Number(await value(page, "hill-2"))).toBe(before);
  await hill(2).focus();
  // The rhythm one has written comes back, one arrow after another.
  const wheel = page.getByTestId("land-wheel");
  const rhythm = (await spoken(page, "land-wheel"))!;
  await wheel.focus();
  await page.keyboard.press("ArrowRight");
  await expect(wheel).not.toHaveAttribute("aria-valuetext", rhythm);
  await page.keyboard.press("ArrowLeft");
  await expect(wheel).toHaveAttribute("aria-valuetext", rhythm);
  await hill(2).focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => gesture(page)).toBe("journey");
  await expect(page.getByTestId("stop-2")).toHaveAttribute("aria-current", /.+/);
  await page.keyboard.press("Escape");
  await expect.poll(() => gesture(page)).toBeNull();
  // The music goes on, and the eye stays with the hand.
  await hill(2).focus();
  const [x] = await place(hill(2));
  await page.keyboard.press("Space");
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i);
  await page.waitForTimeout(2500);
  expect(Math.abs((await place(hill(2)))[0] - x)).toBeLessThan(10);
  // What had stepped aside comes back for whoever takes the mouse again.
  await expect(page.locator(".overhead")).toHaveClass(/away/);
  await page.mouse.move(600, 400);
  await page.mouse.move(620, 420);
  await page.getByTestId("worlds").click();
  await expect(page.getByTestId("to-forest")).toBeVisible();
});

test("closing what listens to a rhythm leaves the theme where it is", async ({ page }) => {
  await enter(page, "scene-forest");
  await page.getByTestId("gesture-theme").click();
  await page.getByTestId("tap").click();
  await expect(page.getByTestId("tap-pad")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tap-pad")).toHaveCount(0);
  expect(await gesture(page)).toBe("theme");
});

test("whatever the page, nothing covers the sun nor the wheel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enter(page, "blank-ocean");
  await page.getByTestId("gesture-journey").click();
  await page.getByTestId("gesture-land").click();
  await expect(page.getByTestId("wish")).toBeVisible();
  /** Whether a hand reaches something, and each side of it. */
  const free = async (id: string, sides: number[]) => {
    const [x, y] = await place(page.getByTestId(id));
    return page.evaluate(([y, ...all]) => all.every((x) => Boolean(document.elementFromPoint(x, y)?.closest("[data-testid=land]"))), [y, ...sides.map((side) => x + side)]);
  };
  for (const [width, height] of [[320, 568], [390, 780], [568, 320], [667, 375], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(() => free("land-sun", [0]), `sun ${width}×${height}`).toBe(true);
    await expect.poll(() => free("land-wheel", [-32, 0, 32]), `wheel ${width}×${height}`).toBe(true);
  }
});

test("on a phone, a world fits the screen, and a second finger does not take over from the first", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
  let tune = () => {};
  const tuned = new Promise<void>((resolve) => (tune = resolve));
  await page.route(/\.(mp3|ogg|wav)$/, async (route) => {
    await tuned;
    await route.continue();
  });
  await page.goto("/studio/#/world");
  await page.getByTestId("scene-stars").click();
  await expect(page.locator(".tuning-note")).not.toBeEmpty();
  expect(await wide()).toBeLessThanOrEqual(390);
  tune();
  await expect(page.locator(".tuning-note")).toBeEmpty();
  expect(await wide()).toBeLessThanOrEqual(390);
  await page.getByTestId("play").click();
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...fingers: Point[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: fingers.map(([x, y], id) => ({ x, y, id })) });
  const before = await spoken(page, "land-sun");
  const [x, y] = await place(page.getByTestId("land-sun"));
  await touch("touchStart", [x, y]);
  await touch("touchMove", [x, y + 20]);
  await touch("touchMove", [x, y + 60]);
  await expect.poll(async () => (await place(page.getByTestId("land-sun")))[1]).toBeGreaterThan(y + 50);
  const drawn = await spoken(page, "land-sun");
  expect(drawn).not.toBe(before);
  await touch("touchStart", [x, y + 60], [x + 60, y + 200]);
  await touch("touchMove", [x, y + 60], [x + 60, y + 120]);
  expect(await spoken(page, "land-sun")).toBe(drawn);
  await touch("touchMove", [x, y + 5], [x + 60, y + 120]);
  await expect.poll(() => spoken(page, "land-sun")).toBe(before);
  await touch("touchMove", [x, y + 60], [x + 60, y + 90]);
  await expect.poll(() => spoken(page, "land-sun")).toBe(drawn);
  await touch("touchEnd");
  expect(await spoken(page, "land-sun")).toBe(drawn);
  await page.getByTestId("undo").click();
  expect(await spoken(page, "land-sun")).toBe(before);
});

test.describe("with a finger", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("a tap opens what it touches, and presses nothing of what opens under it", async ({ page }) => {
    await enter(page, "scene-ocean");
    await page.getByTestId("gesture-tide").tap();
    const [x, y] = await place(page.getByTestId("surprise"));
    await page.keyboard.press("Escape");
    await expect.poll(() => gesture(page)).toBeNull();
    await place(page.getByTestId("land-water"));
    // The panel comes from below: its first button starts from here.
    const below: Point = [x, y + 58];
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)!.closest("[data-testid]")!.getAttribute("data-testid"), below)).toBe("land");
    await page.touchscreen.tap(...below);
    await expect.poll(() => gesture(page)).toBe("tide");
    await page.waitForTimeout(400);
    await expect(page.getByTestId("undo")).toBeDisabled();
    // The next tap is meant for the button.
    await page.touchscreen.tap(x, y);
    await expect(page.getByTestId("undo")).toBeEnabled();
  });

  test("a hand takes over from the keyboard, and what had stepped aside comes back", async ({ page }) => {
    await enter(page, "scene-ocean");
    const hill = page.getByTestId("hill-1");
    await hill.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator(".overhead")).toHaveClass(/away/);
    const session = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...fingers: Point[]) => session.send("Input.dispatchTouchEvent", { type, touchPoints: fingers.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [300, 640]);
    for (let x = 280; x >= 120; x -= 40) await touch("touchMove", [x, 640]);
    await page.waitForTimeout(150); // browsers take a tap for the end of a throw
    await touch("touchMove", [120, 640]);
    await touch("touchEnd");
    await expect(page.locator(".overhead")).not.toHaveClass(/away/);
    await expect(page.locator(".handle:focus")).toHaveCount(0);
    await page.getByTestId("worlds").tap();
    await expect(page.getByTestId("to-forest")).toBeVisible();
  });
});
