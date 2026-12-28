import { expect, test, type Locator, type Page } from "@playwright/test";

type Point = [x: number, y: number];

/** Where a handle of the land is, once the land has come to rest. */
async function place(locator: Locator): Promise<Point> {
  const read = async (): Promise<Point> => {
    const { x, y, width, height } = (await locator.boundingBox())!;
    return [x + width / 2, y + height / 2];
  };
  let before = await read();
  await expect
    .poll(async () => {
      const now = await read();
      const moved = Math.hypot(now[0] - before[0], now[1] - before[1]);
      before = now;
      return moved;
    }, { intervals: [200] })
    .toBeLessThan(0.5);
  return before;
}

/** Takes a handle with the mouse and leads it somewhere, in one go. */
async function drag(page: Page, id: string, by: Point) {
  const [x, y] = await place(page.getByTestId(id));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + by[0], y + by[1], { steps: 8 });
  await page.mouse.up();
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
  const moves: Array<[id: string, by: Point]> = [["hill-2", [0, -60]], ["bird-1", [0, -40]], ["land-water", [0, -30]], ["land-wheel", [40, 60]], ["land-sun", [-60, 40]]];
  for (const [id, by] of moves) {
    const before = await spoken(page, id);
    await drag(page, id, by);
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

test("a world with nothing in it grows whole by itself, changes its setting, then leaves with its owner", async ({ page }) => {
  await enter(page, "blank-forest");
  await expect(page.locator("[data-testid^=go-]")).toHaveCount(1);
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("grow")).toHaveCount(0);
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
  expect(errors).toEqual([]);
});

test("the same piece is a world, or seven drawings", async ({ page }) => {
  await page.goto("/studio/#/compose");
  await page.getByTestId("scene-cave").click();
  await expect(page.locator(".sky .disc")).toBeVisible();
  const light = await page.getByTestId("sun").getAttribute("aria-valuetext");
  await page.getByTestId("gesture-land").click();
  await expect(page.getByTestId("land")).toBeVisible();
  expect(page.url()).toMatch(/#\/world\/.+/);
  await page.getByTestId("gesture-light").click();
  expect(light).toContain((await spoken(page, "land-sun"))!.split(",")[0]);
  await page.goBack();
  await expect(page.locator(".sky .disc")).toBeVisible();
  await expect(page.getByTestId("land")).toHaveCount(0);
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
});

test("on a phone, a world fits the screen, and a second finger does not take over from the first", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await enter(page, "scene-stars");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const session = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...fingers: Point[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: fingers.map(([x, y], id) => ({ x, y, id })) });
  const before = await spoken(page, "land-sun");
  const [x, y] = await place(page.getByTestId("land-sun"));
  await touch("touchStart", [x, y]);
  await touch("touchMove", [x, y + 20]);
  await touch("touchMove", [x, y + 60]);
  await expect.poll(() => spoken(page, "land-sun")).not.toBe(before);
  const drawn = await spoken(page, "land-sun");
  await touch("touchStart", [x, y + 60], [x + 60, y + 200]);
  await touch("touchMove", [x, y + 60], [x + 60, y + 120]);
  await touch("touchEnd");
  expect(await spoken(page, "land-sun")).toBe(drawn);
  await page.getByTestId("undo").click();
  expect(await spoken(page, "land-sun")).toBe(before);
});
