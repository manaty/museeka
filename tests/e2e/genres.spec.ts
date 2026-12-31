import { expect, test, type Locator, type Page } from "@playwright/test";
import { quizOf } from "../../src/studio/genres/quiz";
import { holdInstruments, onInstruments } from "./instruments";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const tuning = (page: Page) => page.getByText("The instruments are tuning up");
const toggle = (page: Page) => page.getByRole("button", { name: /^(play|pause)$/i });

/** Whether every part is whole on the screen. */
async function expectInSight(...parts: Locator[]) {
  for (const part of parts) await expect(part).toBeInViewport({ ratio: 0.98 });
}

/** Opens the listening game. The hour decides what is asked: at this one, a genre that needs recordings comes first. */
async function openGame(page: Page) {
  let hour = 1;
  while (quizOf(hour)[0].answer !== "baroque") hour++;
  await page.clock.setFixedTime(hour);
  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("quiz").click();
  return quizOf(hour);
}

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
  expect(Math.abs((await orbit(page)) - 1)).toBeLessThan(0.12);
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
    const button = page.getByTestId(`wear-${facet}`);
    const { middle } = await box(button);
    await button.click();
    await expect(button).toHaveAttribute("aria-checked", "false");
    expect(Math.abs((await box(button)).middle - middle), facet).toBeLessThan(20); // still under the finger, to be pressed again
  }
  await expect(page.getByTestId("habits")).toContainText("Only the tune is left");
  await expect(page.getByTestId("play")).toHaveAccessibleName(/pause/i); // what changes is heard at once
  await page.getByTestId("begin").click();
  await expect(page.locator(".goals li.ok")).toHaveCount(0);
  await lay(page, "low", 9);
  await lay(page, "chords", 5, 13);
  await expect(page.locator(".goals li.ok")).toHaveCount(2); // the snare is still where a rock band leaves it
  await expect(page.getByRole("listitem").filter({ hasText: /, done$/ })).toHaveCount(2);
  await lay(page, "bright", 9);
  await expect(page.locator(".goals li.ok")).toHaveCount(3);
  await expect(page.getByTestId("learned")).toBeVisible();
  await page.getByTestId("next").click();
  await expect(title(page)).toHaveText("Hip-hop");
  await page.getByTestId("to-map").click();
  await expect(page.locator(".genres .found")).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId("to-reggae").locator(".found")).toBeVisible();
});

test("whatever the drawing, an exercise is won by doing what its page says", async ({ page }) => {
  const met = page.locator(".goals li.ok");
  const press = async (grip: string, key: string, times = 1) => {
    for (let time = 0; time < times; time++) await page.getByTestId(grip).press(key);
  };
  const open = async (genre: string, lit: number) => {
    await page.goto(`/studio/#/learn/${genre}`);
    await page.getByTestId("begin").click();
    await expect(met).toHaveCount(lit);
  };

  // A line that walks up, then down again.
  await open("chant", 1);
  await press("note-2", "ArrowUp");
  await press("note-3", "ArrowDown", 2);
  await press("note-4", "ArrowDown");
  await press("note-5", "ArrowDown");
  await expect(page.getByTestId("learned")).toBeVisible();

  // Four figures, each a step lower.
  await open("baroque", 0);
  for (const lower of [1, 2, 3]) {
    await press(`star-${5 + lower}`, "Enter");
    await press("turn-down", "Enter", lower);
  }
  await expect(page.getByTestId("learned")).toBeVisible();

  // Three lines. Only one island is home, and each part begins at its first stop.
  await open("blues", 1);
  await expect(page.locator(".island .house")).toHaveCount(1);
  await expect(page.getByTestId("island-0-0-true").locator(".house")).toBeAttached();
  await expect(page.getByTestId("island-0-0-true")).toHaveAccessibleName("G, home");
  await expect(page.getByTestId("island-0")).not.toHaveAccessibleName(/, home$/);
  for (const [part, island] of [[1, "island-3"], [2, "island-4-7-true"]]) {
    await page.locator(`label:has(input[name="section"][value="${part}"])`).click();
    await page.getByTestId(island as string).click();
    await expect(met).toHaveCount((part as number) + 1);
  }
  await expect(page.getByTestId("learned")).toBeVisible();

  // The drums alone in the middle, then everyone again.
  await open("hiphop", 0);
  for (const passage of [2, 3]) await press(`passage-${passage}`, "ArrowDown", 3);
  await expect(page.getByTestId("learned")).toBeVisible();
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

for (const [width, height] of [[320, 568], [844, 390], [1280, 600]]) {
  test(`on a screen of ${width} by ${height} pixels, the stop that plays, its name and the way out stay in sight down the river`, async ({ page }) => {
    const here = page.locator("li.here");
    const inSight = () => expectInSight(title(page), page.getByTestId("stop"), here.locator(".disc"), here.locator("strong"));
    await page.setViewportSize({ width, height });
    await page.goto("/studio/#/learn/genres");
    await page.getByTestId("descend").click();
    for (let stop = 0; stop < 16; stop++) {
      if (stop > 0) await page.getByTestId("skip").dispatchEvent("click"); // a click would first bring the button in sight
      await expect(here).toHaveAttribute("data-stop", String(stop));
      await inSight();
    }
    await page.getByTestId("skip").press("Enter");
    await expect(here).toHaveAttribute("data-stop", "15");
    await page.setViewportSize({ width: height, height: width }); // the phone turns
    await inSight();
  });
}

test.describe("in French, where the names are longer", () => {
  test.use({ locale: "fr-FR" });

  test("the whole map is in sight while something plays, and no name touches another stop", async ({ page }) => {
    /** Names and dates that are cut, or closer than 8 pixels to the disc of another stop. */
    const troubles = () =>
      page.evaluate(() => {
        const frame = document.querySelector(".scroller")!.getBoundingClientRect();
        const stops = [...document.querySelectorAll("li[data-stop]")].map((stop) => {
          const { x, y, width } = stop.querySelector(".disc")!.getBoundingClientRect();
          const texts = [...stop.querySelectorAll("strong, span:not(.visually-hidden)")].map((text) => {
            const range = document.createRange();
            range.selectNodeContents(text);
            return { said: text.textContent!, ...(range.getBoundingClientRect().toJSON() as DOMRect) };
          });
          return { stop, x: x + width / 2, y: y + width / 2, radius: width / 2, texts };
        });
        return stops.flatMap(({ stop, texts }) =>
          texts.flatMap(({ said, left, right, top, bottom }) => [
            ...(top < frame.top || bottom > frame.bottom ? [`${said} is cut`] : []),
            ...stops
              .filter((other) => other.stop !== stop && Math.hypot(Math.max(left - other.x, 0, other.x - right), Math.max(top - other.y, 0, other.y - bottom)) < other.radius + 8)
              .map((other) => `${said} touches ${other.texts[0].said}`)
          ])
        );
      });
    for (const [width, height] of [[1280, 720], [1366, 650], [1440, 790], [1536, 730], [1920, 950], [1180, 820], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/studio/#/learn/genres");
      await page.getByTestId("descend").click();
      await expect.poll(troubles, `the descent on ${width} × ${height}`).toEqual([]);
      await page.getByTestId("stop").click();
      await page.getByTestId("quiz").click();
      await expect.poll(troubles, `the game on ${width} × ${height}`).toEqual([]);
      await page.getByRole("button", { name: "Revenir à la carte" }).click();
    }
  });
});

test("on a phone held sideways, the game keeps its question, its answers and its buttons in sight", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const rounds = await openGame(page);
  for (const { answer, choices } of rounds.slice(0, 3)) {
    await expectInSight(title(page), toggle(page), ...choices.map((id) => page.getByTestId(`answer-${id}`)));
    await page.getByTestId(`answer-${answer}`).dispatchEvent("click");
    await expectInSight(page.getByText(/^Yes, this is/), page.getByTestId("next"), page.locator("li.here .disc"));
    await page.getByTestId("next").dispatchEvent("click");
  }
});

test("a stop answers over the whole of its disc, and the door to the river covers no lesson", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio/#/learn/genres");
  await expect(page.getByTestId("to-chiptune")).toBeVisible();
  const strays = await page.evaluate(() =>
    [...document.querySelectorAll("li[data-stop]")].flatMap((stop) => {
      const disc = stop.querySelector(".disc")!;
      disc.scrollIntoView({ block: "center", inline: "center" });
      const { left, top, width, height } = disc.getBoundingClientRect();
      const stray = [0.06, 0.94].map((share) => document.elementFromPoint(left + width * share, top + height / 2)).find((met) => !stop.contains(met));
      return stray ? [`${stop.textContent} opens ${stray.closest("li")?.textContent}`] : [];
    })
  );
  expect(strays).toEqual([]);

  await page.goto("/studio/#/learn");
  for (const [width, height] of [[844, 390], [932, 430], [960, 540], [1024, 600], [1280, 600], [1366, 650], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const covered = () =>
      page.evaluate(() => {
        const door = document.querySelector(".door")!.getBoundingClientRect();
        return [...document.querySelectorAll(".trail li a > *")]
          .filter((part) => {
            const { left, right, top, bottom } = part.getBoundingClientRect();
            return right > door.left && left < door.right && bottom > door.top && top < door.bottom;
          })
          .map((part) => part.closest("a")!.textContent);
      });
    await expect.poll(covered, { message: `${width} by ${height}` }).toEqual([]);
  }
});

test("whatever the screen, the mixing table keeps still, its words apart and the music at hand", async ({ page }) => {
  await page.goto("/studio/#/learn/mix");
  for (const [width, height] of [[320, 568], [390, 844], [799, 600], [810, 1080], [812, 375], [1024, 700], [1099, 800], [1100, 700], [1280, 720], [1366, 625], [1440, 900]]) {
    const screen = `${width} by ${height}`;
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(100);
    const { turns, tangled, outside, astray } = await page.evaluate(async () => {
      const mixer = document.querySelector(".mixer")!;
      let turns = 0;
      const watcher = new MutationObserver(() => turns++);
      watcher.observe(mixer, { attributes: true, attributeFilter: ["class"] });
      await new Promise((resolve) => setTimeout(resolve, 250));
      watcher.disconnect();
      const texts = [...mixer.querySelectorAll(".names button, .column > strong, .column label span")]
        .map((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return { text: element.textContent, seen: element.clientWidth > 1, box: range.getBoundingClientRect() };
        })
        .filter(({ seen }) => seen);
      const tangled = texts.flatMap((one, index) =>
        texts.slice(index + 1).filter(({ box }) => box.left < one.box.right && box.right > one.box.left && box.top < one.box.bottom - 1 && box.bottom > one.box.top + 1).map(({ text }) => `${one.text} / ${text}`)
      );
      const outside = texts.filter(({ box }) => box.left < 0 || box.right > innerWidth).map(({ text }) => text);
      // The last canal ends in the middle of what the habits make together.
      const [last, disc] = [[...mixer.querySelectorAll<SVGPathElement>(".waters .stream")].at(-1)!, mixer.querySelector(".result .disc")!.getBoundingClientRect()];
      const { y } = last.getPointAtLength(last.getTotalLength());
      const astray = mixer.classList.contains("small") ? 0 : Math.abs(last.getBoundingClientRect().top - last.getBBox().y + y - (disc.top + disc.height / 2));
      return { turns, tangled, outside, astray };
    });
    expect(turns, screen).toBe(0);
    expect(tangled, screen).toEqual([]);
    expect(outside, screen).toEqual([]);
    expect(astray, screen).toBeLessThan(2);
    await expectInSight(page.getByTestId("play"));
  }
});

test("on a phone, no island covers the words of the sea chart", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio/#/learn/blues");
  await page.getByTestId("begin").click();
  await expect(page.getByText("tension ↑")).toBeVisible();
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(800); // islands glide to their new place
    const covered = await page.evaluate(() => {
      const words = [...document.querySelectorAll(".chart .edge")].map((word) => ({ word: word.textContent, box: word.getBoundingClientRect() }));
      return [...document.querySelectorAll(".chart .ground")].flatMap((ground) => {
        const { left, right, top, bottom } = ground.getBoundingClientRect();
        return words.filter(({ box }) => box.left < right && box.right > left && box.top < bottom && box.bottom > top).map(({ word }) => word);
      });
    });
    expect(covered, `${width} by ${height}`).toEqual([]);
  }
});

test("on the thread of the stops, the way back and the stop of the day are always whole", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 768 });
  for (const id of ["reggae", "chiptune"]) {
    await page.goto(`/studio/#/learn/${id}`);
    for (const width of [960, 1024, 1080, 600, 1024]) {
      await page.setViewportSize({ width, height: 768 }); // a tablet turns, or shares its screen
      await expectInSight(page.getByTestId("to-map"), page.getByTestId(`stop-${id}`));
    }
  }
});

test("while the instruments are on their way, the pages of the river say so, and a second press calls them off", async ({ page }) => {
  const arrive = await holdInstruments(page);
  await openGame(page);
  await expect(tuning(page)).toBeVisible();
  await expect(toggle(page)).toHaveAccessibleName(/pause/i);
  await toggle(page).click();
  await expect(tuning(page)).toBeHidden();
  await expect(toggle(page)).toHaveAccessibleName(/play/i);

  await page.goto("/studio/#/learn/mix");
  await page.getByTestId("idea-beach").click();
  await expect(tuning(page)).toBeVisible();
  await expect(toggle(page)).toHaveAccessibleName(/pause/i);

  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("descend").click();
  await expect(tuning(page)).toBeVisible();
  arrive();
  await expect(tuning(page)).toBeHidden({ timeout: 20_000 });
  await expect(page.locator(".light .firefly")).toBeAttached();
});

test("a warning shows where people are looking", async ({ page }) => {
  await onInstruments(page, (route) => route.abort());
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("No room left", "QuotaExceededError");
    };
  });
  const warning = page.getByRole("alert");
  await openGame(page);
  await expect(warning).toContainText("One instrument did not arrive");
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const open of ["mix", "blues"]) {
      await page.goto(`/studio/#/learn/${open}`);
      await page.reload();
      await page.getByRole("button", { name: "Take it to Compose" }).click();
      await expect(warning).toContainText("no room left");
      await expectInSight(warning);
    }
  }
});

test("with a keyboard alone, nobody gets lost down the river nor in the game", async ({ page }) => {
  const [{ answer, choices }] = await openGame(page);
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByTestId(`answer-${choices[0]}`)).toBeFocused();
  for (const id of [choices.find((choice) => choice !== answer), answer]) {
    await page.getByTestId(`answer-${id}`).press("Enter");
    await expect(page.getByTestId(`answer-${id}`)).toBeFocused();
  }
  await page.getByTestId("next").press("Enter");
  await expect(page.getByText("Round 2 of 5")).toBeVisible();
  await expect(title(page)).toBeFocused();
  await page.getByRole("button", { name: "Back to the map" }).press("Enter");
  await expect(title(page)).toBeFocused();
  await page.getByTestId("descend").press("Enter");
  await expect(title(page)).toHaveText("The plain tune");
  await expect(title(page)).toBeFocused();
  await page.getByTestId("stop").press("Enter");
  await expect(title(page)).toBeFocused();
});

test("once the star is won, the panel stays where it is put, and whoever asks for less motion is taken there at once", async ({ page }) => {
  await page.addInitScript(() => {
    const ways: unknown[] = ((window as unknown as { ways: unknown[] }).ways = []);
    const scroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      ways.push((options as ScrollIntoViewOptions).behavior);
      scroll.call(this, options);
    };
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/studio/#/learn/baroque");
  await page.getByTestId("begin").click();
  for (const lower of [1, 2, 3]) {
    await page.getByTestId(`star-${5 + lower}`).press("Enter");
    for (let step = 0; step < lower; step++) await page.getByTestId("turn-down").press("Enter");
  }
  await expect(page.getByTestId("learned")).toBeVisible();
  const panel = page.locator(".panel");
  for (const version of ["The model", "Yours"]) {
    await page.locator("label").filter({ hasText: version }).click();
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop), version).toBe(0); // the page itself never moves
  }
  await panel.evaluate((element) => (element.scrollTop = 0));
  await page.waitForTimeout(1000);
  expect(await panel.evaluate((element) => element.scrollTop)).toBe(0);
  await page.goto("/studio/#/learn/genres");
  await page.getByTestId("descend").click();
  await page.getByTestId("skip").click();
  await expect(title(page)).toHaveText("Plainchant");
  expect(await page.evaluate(() => (window as unknown as { ways: unknown[] }).ways)).not.toContain("smooth");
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
  // Another drawing brings another panel: it opens where the last one was, with the same switch under the finger.
  await page.goto("/studio/#/learn/ewe");
  const band = page.getByTestId("wear-band");
  await band.scrollIntoViewIfNeeded();
  const { middle } = await box(band);
  await band.click();
  await expect(page.getByTestId("composer")).toHaveAttribute("data-gesture", "tide");
  expect(Math.abs((await box(band)).middle - middle)).toBeLessThan(20);
  await page.keyboard.press("Enter");
  await expect(band).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("look-chords").click(); // the text of a habit comes in sight when its name is pressed
  await expect(page.getByText("No chain of chords. The music moves forward through rhythm and voices.")).toBeInViewport();
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    for (const open of ["", "/genres", "/mix", "/chant", "/swing", "/hiphop"]) {
      await page.goto(`/studio/#/learn${open}`);
      await expect(title(page)).toBeVisible();
      // Neither the page nor what scrolls in it hides anything on the side, and nothing hangs below the screen.
      expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(".trail, .genres, .panel")].map(({ scrollWidth }) => scrollWidth)), open).toEqual([width, width]);
      expect(await page.evaluate(() => document.documentElement.scrollHeight), open).toBe(height);
    }
  }
});
