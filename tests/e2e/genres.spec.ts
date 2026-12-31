import { expect, test, type Locator, type Page } from "@playwright/test";

const title = (page: Page) => page.getByRole("heading", { level: 1 });

async function box(locator: Locator) {
  const { x, y, width, height } = (await locator.boundingBox())!;
  return { left: x, right: x + width, middle: y + height / 2 };
}

/** How far the firefly is from the middle of the stop that plays: 1 on the edge of its disc. */
function orbit(page: Page) {
  return page.evaluate(() => {
    const [light, disc] = [".light .body", "li.here .disc"].map((selector) => {
      const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2, radius: width / 2 };
    });
    return Math.hypot(light.x - disc.x, light.y - disc.y) / disc.radius;
  });
}

/** The share of its time a page spends in its scripts, from 0 to 1. */
async function effort(page: Page) {
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  const spent = async () => (await session.send("Performance.getMetrics")).metrics.find(({ name }) => name === "ScriptDuration")!.value;
  const before = await spent();
  await page.waitForTimeout(1500);
  return ((await spent()) - before) / 1.5;
}

/** Lays pebbles on a ring of the wheel, and takes the others away. */
async function lay(page: Page, ring: string, ...steps: number[]) {
  await page.getByTestId(`ring-${ring}`).click();
  const grips = page.locator("[data-testid^=step-]");
  for (let step = 1; step <= (await grips.count()); step++) {
    const grip = page.getByTestId(`step-${step}`);
    if ((await grip.getAttribute("aria-checked")) !== String(steps.includes(step))) await grip.press("Enter");
  }
}

test("the river of genres opens from the lessons, runs from stop to stop, and lets people step ashore", async ({ page }) => {
  await page.goto("/studio/#/learn");
  await page.getByTestId("to-genres").click();
  await page.getByTestId("descend").click();
  await expect(title(page)).toHaveText("The plain tune");
  await expect(page.locator(".light .firefly")).toBeAttached();
  expect(await orbit(page)).toBeCloseTo(1, 0);
  for (const [index, name] of ["Plainchant", "Ewe drumming", "Baroque"].entries()) {
    await page.getByTestId("skip").click();
    await expect(title(page)).toHaveText(name);
    await expect(page.locator("li.here")).toHaveAttribute("data-stop", String(index + 1));
  }
  await expect(page.locator('[data-stop="3"] .sounding').first()).toBeAttached();
  expect(await effort(page)).toBeLessThan(0.4); // only the stop that plays is drawn again
  await page.getByTestId("stop").click();
  await expect(title(page)).toHaveText("The river of genres");
  await expect(page.locator("li.here, .firefly")).toHaveCount(0);
  await page.getByTestId("to-reggae").click();
  await expect(title(page)).toHaveText("Reggae");
  await page.getByRole("link", { name: "Blues" }).first().click();
  await expect(title(page)).toHaveText("Blues");
  await page.getByTestId("to-map").click();
  await page.getByRole("link", { name: "The eight lessons" }).click();
  await expect(page.getByTestId("lessons")).toBeVisible();
});

test("the listening game tells what gives each genre away, then names the ones to hear again", async ({ page }) => {
  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("quiz").click();
  const said = page.getByRole("status");
  const missed: string[] = [];
  for (let round = 1; round <= 5; round++) {
    await expect(page.getByText(`Round ${round} of 5`)).toBeVisible();
    await expect(page.locator("li.choice")).toHaveCount(4);
    const answers = page.locator(".answers button");
    for (let tries = 0; tries < 4; tries++) {
      const name = await answers.nth(tries).innerText();
      await answers.nth(tries).click();
      await expect(said).toHaveText(/^(Yes, this is|No\. This is how to know)/);
      if (!(await said.innerText()).startsWith("Yes")) continue;
      if (tries > 0) missed.push(name);
      break;
    }
    await page.getByTestId("next").click();
  }
  await expect(title(page)).toHaveText(new RegExp(`^${5 - missed.length} out of 5`));
  await expect(page.locator(".genres header p a")).toHaveText(missed);
});

test("a genre takes off what it wears, is put back together by hand, and keeps its star", async ({ page }) => {
  await page.goto("/studio/#/learn/reggae");
  for (const facet of ["beat", "chords", "phrase", "band"]) {
    await page.getByTestId(`wear-${facet}`).click();
    await expect(page.getByTestId(`wear-${facet}`)).toHaveAttribute("aria-checked", "false");
  }
  await expect(page.getByTestId("habits")).toContainText("Only the tune is left");
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i); // what changes is heard at once
  await page.getByTestId("begin").click();
  await expect(page.locator(".goals li.ok")).toHaveCount(0);
  await lay(page, "low", 9);
  await lay(page, "bright", 9);
  await lay(page, "chords", 3, 7, 11, 15);
  await expect(page.locator(".goals li.ok")).toHaveCount(3);
  await expect(page.getByTestId("learned")).toBeVisible();
  await page.getByTestId("next").click();
  await expect(title(page)).toHaveText("Hip-hop");
  await page.getByTestId("to-map").click();
  await expect(page.locator(".genres .found")).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId("to-reggae").locator(".found")).toBeVisible();
});

test("on the mixing table, each name stands beside its own row, and a mix leaves for the Composer", async ({ page }) => {
  await page.goto("/studio/#/learn/mix");
  const cell = (facet: string, id: string) => page.getByTestId(`${facet}-${id}`).locator("..");
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const id of ["plain", "chant", "chiptune"]) {
      const [name, first, last] = await Promise.all([page.getByTestId(`all-${id}`), cell("beat", id), cell("band", id)].map(box));
      for (const other of [first, last]) expect(Math.abs(name.middle - other.middle), `${id} on ${width} pixels`).toBeLessThan(2);
      expect(name.right).toBeLessThanOrEqual(first.left);
      expect(last.right).toBeLessThanOrEqual(width);
    }
  }
  await page.getByTestId("idea-beach").click();
  await expect(page.getByTestId("mix-name")).toHaveText("Bach at the beach");
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i); // a new mix is heard at once
  await cell("band", "chiptune").click();
  await expect(page.getByTestId("mix-name")).toHaveText("Bossa nova × Baroque × Chiptune");
  await page.getByTestId("play").click();
  await expect(page.getByTestId("play")).toHaveAccessibleName(/play/i);
  await page.getByTestId("all-swing").click();
  await expect(page.getByTestId("mix-name")).toHaveText("Swing");
  await page.getByTestId("carry").click();
  await expect(page).toHaveURL(/#\/compose\//);
  await page.goto("/studio/#/compose");
  await expect(page.getByText("Swing", { exact: true })).toBeVisible();
});

test("on a phone, the river turns to the stop that plays, and no page of it is wider than the screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("descend").click();
  for (let stop = 1; stop <= 6; stop++) {
    await page.getByTestId("skip").click();
    await expect
      .poll(async () => {
        const { left, right } = await box(page.locator(`[data-stop="${stop}"] .rosette`));
        return left >= 0 && right <= 390;
      }, { message: `stop ${stop}` })
      .toBe(true);
  }
  for (const open of ["genres", "mix", "chant", "swing", "hiphop"]) {
    await page.goto(`/studio/#/learn/${open}`);
    await expect(title(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), open).toBeLessThanOrEqual(390);
  }
});
