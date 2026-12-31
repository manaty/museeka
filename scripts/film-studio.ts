/**
 * Films the Studio for the invitations shown between two pieces (src/ui/invitations.ts).
 * To run again when one of its pages changes:
 *
 *   npm run film:studio                 every film
 *   npm run film:studio -- land stones  only these
 *
 * Needs ffmpeg with SVT-AV1, and the Chromium of `npx playwright install chromium`
 * or another one named in CHROMIUM.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Page } from "@playwright/test";
import tonejsMidi from "@tonejs/midi";
import { build, preview } from "vite";

const OUT = resolve("public/films");
/** The site as it goes online, built for the occasion. */
const SITE = resolve("node_modules/.film-studio");
const [WIDTH, HEIGHT, FPS] = [640, 400, 30];
const NIGHT = "0x0b1230";
const FADE = 8;

type Place = [number, number];

/** A film set: the page, and a hand that can be seen at work on it. */
class Shoot {
  readonly frames: Buffer[] = [];
  /** How fast time goes by on the page. */
  pace = 1;
  private hand = { x: 0, y: 0, seen: false, down: false };

  constructor(readonly page: Page) {}

  /**
   * Films for some seconds. The page's clock is stopped and pushed forward one
   * frame at a time, so that a slow machine still makes a smooth film.
   */
  async roll(seconds: number, each?: (share: number) => Promise<void>) {
    const count = Math.round(seconds * FPS);
    for (let index = 1; index <= count; index += 1) {
      await each?.(index / count);
      await this.page.clock.runFor((1000 / FPS) * this.pace);
      this.frames.push(await this.page.screenshot({ type: "jpeg", quality: 95 }));
    }
  }

  /** Lets time pass without filming it. */
  async skip(seconds: number) {
    for (let left = seconds * 1000; left > 0; left -= 50) await this.page.clock.runFor(50);
  }

  async until(ready: () => unknown) {
    // Workers and downloads run on, whatever the page's clock says.
    for (let tries = 0; tries < 1200 && !(await this.page.evaluate(ready)); tries += 1) {
      await this.page.waitForTimeout(50);
      await this.page.clock.runFor(16);
    }
  }

  async point(x: number, y: number) {
    Object.assign(this.hand, { x, y, seen: true });
    await this.page.mouse.move(x, y);
    await this.showHand();
  }

  /** Leads the hand to a place, or to something that may move on the way. */
  async glide(to: Place | (() => Promise<Place>), seconds: number) {
    const from = { ...this.hand };
    await this.roll(seconds, async (share) => {
      const [x, y] = typeof to === "function" ? await to() : to;
      const eased = share * share * (3 - 2 * share);
      await this.point(from.x + (x - from.x) * eased, from.y + (y - from.y) * eased);
    });
  }

  async press() {
    this.hand.down = true;
    await this.page.mouse.down();
    await this.showHand();
  }

  async lift() {
    this.hand.down = false;
    await this.page.mouse.up();
    await this.showHand();
  }

  async tap() {
    await this.press();
    await this.roll(0.08);
    await this.lift();
  }

  async hideHand() {
    this.hand.seen = false;
    await this.showHand();
  }

  private showHand() {
    return this.page.evaluate(({ x, y, seen, down }) => {
      const hand = document.querySelector<HTMLElement>("#hand")!;
      hand.style.translate = `${x}px ${y}px`;
      hand.style.opacity = seen ? "1" : "0";
      hand.classList.toggle("down", down);
    }, this.hand);
  }
}

type Film = {
  page: string;
  /** What is filmed: nothing starts before it is there. */
  subject: string;
  css: string;
  /** What must be ready before the page opens. */
  before?: (page: Page) => Promise<unknown>;
  locale?: string;
  /** Size of the page: a smaller one makes its texts larger on film. */
  view?: { width: number; height: number };
  /** The moment shown to those whose browser does not play films. */
  still: number;
  /** How much is given up to make it light, more where everything moves at once. */
  crf?: number;
  shoot: (shoot: Shoot) => Promise<void>;
};

// ─── On the island ───────────────────────────────────────────────────────

const STAGE = `.studio-header, .panel, .transport, .float, .hover { display: none !important }
  .maker, .maker .stage { position: fixed; inset: 0; width: 100vw; height: 100vh; border-radius: 0 }`;

/** Turns, tilts and approaches the camera, then slides it over the ground. */
async function aim(page: Page, { tilt, closer, slide = [0, 0] }: { tilt: number; closer: number; slide?: Place }) {
  await page.mouse.move(40, 40);
  await page.mouse.down();
  await page.mouse.move(40, 40 + tilt, { steps: 10 });
  await page.mouse.up();
  for (let turn = 0; turn < closer; turn += 1) {
    await page.mouse.wheel(0, -240);
    await page.clock.runFor(16);
  }
  await page.mouse.move(320, 200);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(320 + slide[0], 200 + slide[1], { steps: 10 });
  await page.mouse.up({ button: "right" });
}

/** Grows an island and stops right before its stones come up. */
async function grow(shoot: Shoot) {
  await shoot.page.evaluate(() => document.querySelector<HTMLElement>("[data-testid=grow]")!.click());
  await shoot.until(() => document.querySelector("[data-testid=island-maker][data-phase=ready]"));
}

/** The stone nearest to a point of the picture, found the way a mouse finds it. */
async function stoneNear({ page }: Shoot, [x, y]: Place): Promise<Place> {
  for (let reach = 0; reach <= 120; reach += 8) {
    for (let angle = 0; angle < 2 * Math.PI; angle += reach < 30 ? 0.8 : 0.26) {
      const place: Place = [x + reach * Math.cos(angle), y + reach * Math.sin(angle)];
      await page.mouse.move(...place);
      if (await page.evaluate(() => document.querySelector(".stage.touching"))) return place;
    }
  }
  throw new Error(`No stone around ${x}, ${y}`);
}

// ─── On the other pages ──────────────────────────────────────────────────

const FULL = "position: fixed !important; inset: 0; z-index: 9; border: 0 !important; border-radius: 0 !important;";

/** Gives a form field a value the way a visitor would. */
const fill = (page: Page, selector: string, value: string) =>
  page.evaluate(
    ([selector, value]) => {
      const field = document.querySelector<HTMLInputElement>(selector)!;
      field.value = value;
      for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
    },
    [selector, value] as const
  );

const middle = (page: Page, selector: string, index = 0, share = 0.5): Promise<Place> =>
  page.evaluate(
    ([selector, index, share]) => {
      const { x, y, width, height } = document.querySelectorAll(selector)[index].getBoundingClientRect();
      return [x + width * share, y + height / 2];
    },
    [selector, index, share] as const
  );

/** A few seconds of one of the demo's songs, as a file of its own. */
function excerpt(song: string, from: number, to: number) {
  const { Midi } = tonejsMidi;
  const whole = new Midi(readFileSync(resolve(`public/data/midi/${song}.mid`)));
  const part = new Midi();
  part.header.setTempo(whole.header.tempos[0].bpm);
  for (const { channel, instrument, notes } of whole.tracks) {
    const track = part.addTrack();
    track.channel = channel;
    track.instrument.number = instrument.number;
    for (const { midi, time, duration, velocity } of notes) {
      if (time >= from && time < to - 0.01) track.addNote({ midi, time: time - from, duration: Math.min(duration, to - time), velocity });
    }
  }
  return { name: `${song}.mid`, mimeType: "audio/midi", buffer: Buffer.from(part.toArray()) };
}

const ratings = (locale: string): Film => ({
  page: "corpus",
  subject: ".rating-card",
  locale,
  view: { width: 400, height: 250 },
  css: `.rating-card { ${FULL} padding: 12px 14px !important; background: #191a17 }
    .rating-card h3, .save-row, .sliders label:nth-child(2), .sliders label:nth-child(n + 4), .impressions > span { display: none !important }
    .sliders { grid-template-columns: 1fr !important; gap: 8px !important } .sliders label { padding: 9px 12px 11px !important } .impressions { margin-top: 10px !important }`,
  still: 5.4,
  async shoot(shoot) {
    const { page } = shoot;
    await shoot.point(230, 190);
    await shoot.roll(0.3);
    for (const [slider, to] of [[0, 0.88], [2, 0.8]]) {
      await shoot.glide(await middle(page, ".sliders input", slider), 0.45);
      await shoot.press();
      await shoot.glide(await middle(page, ".sliders input", slider, to), 0.9);
      await shoot.lift();
      await shoot.roll(0.15);
    }
    for (const feeling of [0, 4]) {
      await shoot.glide(await middle(page, ".impressions input", feeling), 0.45);
      await shoot.tap();
      await shoot.roll(0.25);
    }
    await shoot.hideHand();
    await shoot.roll(0.8);
  }
});

/** Drawings leave room above and below them for the buttons, which are not on film. */
const DRAWING = `.studio-header, .panel, .transport, .rail, .stage text { display: none !important }
  .composer { display: block !important } .composer .stage { position: fixed; inset: -74px 0 -62px; width: auto; height: auto; border-radius: 0 }`;

/** The music follows the clock of the film, not the one of the sound card. An arrow function would not do: tsx names it with a helper the page does not have. */
const keepTime = (page: Page) =>
  page.addInitScript(
    () =>
      void Object.defineProperty(BaseAudioContext.prototype, "currentTime", {
        get() {
          return performance.now() / 1000;
        }
      })
  );

const click = (page: Page, id: string) => page.evaluate((id) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)!.click(), id);

// ─── The films ───────────────────────────────────────────────────────────

const FILMS: Record<string, Film> = {
  // The stones come up, then three fireflies play them: violin, piano and cello.
  island: {
    page: "music",
    subject: "[data-testid=song-choices] input:checked",
    css: STAGE,
    still: 5,
    async shoot(shoot) {
      await shoot.page.evaluate(() => document.querySelectorAll<HTMLInputElement>("[data-testid=song-choices] input").forEach((box, index) => box.checked === (index === 1) || box.click()));
      await grow(shoot);
      await aim(shoot.page, { tilt: 14, closer: 7, slide: [30, -90] });
      await shoot.skip(0.3);
      await shoot.roll(3.2);
      await shoot.skip(5.2);
      await shoot.roll(3);
    }
  },

  // A little planet unrolls: the sun, a hill and the water are pulled, then the same music goes from world to world.
  world: {
    page: "world",
    subject: "[data-testid=scene-ocean]",
    css: `.studio-header, .panel, .transport, .rail, .overhead, .notice { display: none !important }
      .composer { display: block !important } .composer :is(.scenery, .stage) { position: fixed; inset: 0; width: 100vw; height: 100vh; border-radius: 0 }`,
    before: keepTime,
    view: { width: 1000, height: 625 },
    still: 3.4,
    crf: 43,
    async shoot(shoot) {
      const { page } = shoot;
      await click(page, "scene-ocean");
      await shoot.until(() => document.querySelector("[data-testid=hill-1]"));
      await shoot.roll(1.9);
      const pull = async (find: () => Promise<Place>, [across, up]: Place, seconds: number) => {
        await shoot.glide(find, 0.35);
        const [x, y] = await find();
        await shoot.press();
        await shoot.glide([x + across, y + up], seconds);
        await shoot.roll(0.2);
        await shoot.lift();
      };
      await shoot.point(560, 330);
      await pull(() => middle(page, "[data-testid=land-sun]"), [-120, 42], 0.8);
      // The land catches up with the music: the hill to pull is the one about to be there.
      const hills = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-testid^=hill-]")].map((hill) => ({ id: hill.dataset.testid, away: Math.abs(hill.getBoundingClientRect().x - 600) }))
      );
      const { id } = hills.reduce((best, hill) => (hill.away < best.away ? hill : best));
      await pull(() => middle(page, `[data-testid=${id}]`), [0, -90], 0.8);
      await pull(async () => [520, 520], [0, -60], 0.7);
      await shoot.hideHand();
      for (const world of ["village", "stars"]) {
        await shoot.roll(0.2);
        await click(page, "worlds");
        await click(page, `to-${world}`);
        await shoot.roll(1.1);
      }
      await click(page, "gesture-loop");
      await shoot.roll(2);
    }
  },

  // The evening falls, a line rises, pebbles make a shape, the tide comes in.
  compose: {
    page: "compose",
    subject: "[data-testid=scene-village]",
    css: DRAWING,
    view: { width: 900, height: 562 },
    still: 3.4,
    async shoot(shoot) {
      const { page } = shoot;
      const scene = async (gesture: string, hand: Place) => {
        await click(page, `gesture-${gesture}`);
        await shoot.skip(0.4);
        await shoot.point(...hand);
        await shoot.roll(0.25);
      };
      await click(page, "scene-village");
      await shoot.skip(0.5);
      await click(page, "play"); // films have no sound
      const [x, y] = await middle(page, ".sky .disc");
      await scene("light", [x, y]);
      await shoot.press();
      await shoot.glide([x - 190, y + 250], 1.3);
      await shoot.lift();
      await scene("theme", [100, 370]);
      await shoot.press();
      await shoot.glide([430, 130], 0.65);
      await shoot.glide([850, 320], 0.75);
      await shoot.lift();
      await shoot.roll(0.25);
      await click(page, "gesture-wheel");
      await click(page, "ring-low");
      await scene("wheel", [450, 281]);
      for (const step of [4, 11, 14]) {
        await shoot.glide(await middle(page, `[data-testid=step-${step}] circle`), 0.2);
        await shoot.tap();
        await shoot.roll(0.1);
      }
      await scene("tide", [450, 120]);
      for (const [passage, to] of [[1, 470], [2, 300], [4, 60]]) {
        const float = await middle(page, `[data-testid=passage-${passage}] rect`);
        await shoot.glide(float, 0.15);
        await shoot.press();
        await shoot.glide([float[0], to], 0.35);
        await shoot.lift();
      }
      await shoot.hideHand();
      await shoot.roll(0.5);
    }
  },

  // The lessons light their notes one by one, then the firefly plays the phrase they make.
  learn: {
    page: "learn",
    subject: ".trail li a",
    css: `.trail header, .trail li strong, .trail li span { display: none !important } .trail .way { ${FULL} height: auto !important; background: linear-gradient(#262a66, #0f1540) }
      .trail li a { top: -28px !important; bottom: auto !important }
      .trail li a.unlit .ring { fill: #141a4a; stroke: var(--hue-color) } .trail li a.unlit svg > :not(.ring) { display: none }`,
    async before(page) {
      await keepTime(page);
      await page.addInitScript(() => localStorage.setItem("museeka.studio.lessons.v1", '["light","journey","rhythm","line","return","question","wheel","tide"]'));
    },
    view: { width: 900, height: 562 },
    still: 4.6,
    async shoot(shoot) {
      const { page } = shoot;
      const light = (star: number, size: number) =>
        page.evaluate(
          ([star, size]) => {
            const link = document.querySelectorAll<HTMLElement>(".trail li a")[star];
            link.classList.toggle("unlit", size === 0);
            link.style.scale = String(size || 1);
          },
          [star, size] as const
        );
      for (let star = 0; star < 8; star++) await light(star, 0);
      await shoot.roll(0.5);
      for (let star = 0; star < 8; star++) {
        for (const size of [1.7, 1.5, 1.3, 1.15, 1.05, 1]) {
          await light(star, size);
          await shoot.roll(1 / FPS);
        }
      }
      await shoot.roll(0.3);
      await click(page, "hear-phrase");
      await shoot.until(() => document.querySelector(".trail .firefly"));
      await shoot.roll(5.1); // as long as the phrase
    }
  },

  // The firefly goes down the river, and each stop lights the waters that feed it and those it feeds.
  genres: {
    page: "learn/genres",
    subject: ".genres .glints",
    css: `.genres > header, .genres .others, .genres li strong, .genres li span { display: none !important }
      .genres .scroller { ${FULL} background: linear-gradient(#1a2058, #0d133c) }`,
    before: keepTime,
    view: { width: 1160, height: 725 },
    still: 4.4,
    async shoot(shoot) {
      const { page } = shoot;
      const here = () => page.evaluate(() => Number(document.querySelector<HTMLElement>("li.here")!.dataset.stop));
      /** How far the firefly is on its way around the stop, from 0 to 1. */
      const turn = () =>
        page.evaluate(() => {
          const [light, disc] = [".light .body", "li.here .disc"].map((selector) => document.querySelector(selector)!.getBoundingClientRect());
          const across = light.x + light.width / 2 - disc.x - disc.width / 2;
          const up = disc.y + disc.height / 2 - light.y - light.height / 2;
          return (Math.atan2(across, up) / (2 * Math.PI) + 1) % 1;
        });
      /** The glints go at the pace of the film too. */
      const flow = () =>
        page.evaluate((step) => {
          for (const drift of document.getAnimations()) {
            if (!(drift instanceof CSSAnimation)) continue;
            drift.pause();
            drift.currentTime = Number(drift.currentTime) + step;
          }
        }, 1000 / FPS);
      await shoot.roll(0.7, flow);
      await click(page, "descend");
      for (let stop = 0; stop < 4; stop++) await click(page, "skip");
      await shoot.until(() => document.querySelector(".light"));
      shoot.pace = 2;
      for (let stop = 4; stop < 15; stop++) {
        while ((await turn()) < 0.9) await shoot.skip(0.1);
        while ((await here()) === stop) await shoot.roll(1 / FPS, flow);
        await shoot.roll(0.15, flow);
      }
      await shoot.roll(0.5, flow);
    }
  },

  // Two mountains and a lake.
  land: {
    page: "scene",
    subject: ".maker canvas",
    css: STAGE,
    still: 5.4,
    async shoot(shoot) {
      const { page } = shoot;
      await fill(page, ".options label:nth-child(1) input", "20");
      await fill(page, ".options label:nth-child(2) input", "10");
      await aim(page, { tilt: 8, closer: 2 });
      await shoot.skip(1);
      await shoot.point(130, 250);
      await shoot.roll(0.2);
      const strokes: Array<[Place, Place, string?]> = [[[215, 250], [245, 236]], [[420, 250], [430, 240]], [[330, 290], [322, 300], "tool-lower"]];
      for (const [from, to, tool] of strokes) {
        if (tool) await page.evaluate((id) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)!.click(), tool);
        await shoot.glide(from, 0.4);
        await shoot.press();
        await shoot.glide(to, 1.3);
        await shoot.lift();
      }
      await shoot.roll(0.6);
    }
  },

  midi: {
    page: "midi",
    subject: "[data-testid=midi-file]",
    css: `.roll { ${FULL} height: 100vh !important; background: #0b1230 !important }`,
    still: 3.5,
    async shoot(shoot) {
      await shoot.page.setInputFiles("[data-testid=midi-file]", excerpt("02-pachelbel-canon", 60, 67));
      await shoot.until(() => document.querySelector(".roll .written"));
      await shoot.page.evaluate(() => document.querySelector<HTMLElement>("[data-testid=midi-play]")!.click());
      await shoot.until(() => document.querySelector(".roll .written.dim"));
      await shoot.roll(7);
    }
  },

  // Two stones heard, then dragged away: the flight follows them.
  stones: {
    page: "music",
    subject: ".maker canvas",
    css: STAGE,
    still: 5.9,
    async shoot(shoot) {
      await grow(shoot);
      await shoot.skip(24);
      await shoot.page.evaluate(() => document.querySelector<HTMLElement>("[data-testid=play]")!.click());
      await aim(shoot.page, { tilt: 12, closer: 8, slide: [212, -60] });
      await shoot.skip(1.5);
      const moves: Array<[Place, Place]> = [
        [await stoneNear(shoot, [205, 180]), [-50, 130]],
        [await stoneNear(shoot, [470, 205]), [-20, 120]]
      ];
      await shoot.point(330, 340);
      await shoot.roll(0.2);
      for (const [[x, y], [dx, dy]] of moves) {
        await shoot.glide([x, y], 0.45);
        await shoot.tap();
        await shoot.roll(0.6);
        await shoot.press();
        await shoot.glide([x + dx, y + dy], 1.1);
        await shoot.lift();
        await shoot.roll(0.55);
      }
      await shoot.hideHand();
      await shoot.roll(0.6);
    }
  },

  // Six instruments trying on other objects and colours.
  objects: {
    page: "objects",
    subject: ".figures img",
    css: `.figures { ${FULL} box-sizing: border-box; padding: 12px !important; background: #0d1536; grid-template: 1fr 1fr / repeat(3, 1fr) !important; gap: 12px !important }
      .figures li { display: block !important; min-height: 0 } .figures li:nth-child(n + 7), .figures li > :not(.portrait), .portrait svg { display: none !important }
      .figures .portrait { width: 100%; height: 100%; aspect-ratio: auto } .figures img { object-fit: contain }`,
    still: 3,
    async shoot(shoot) {
      await shoot.roll(0.7);
      const looks = [
        ["glass_bell", "shell", "#ffb36b"], ["cello", "crystal", "#b79bff"], ["piano", "flower", "#ff9fb0"], ["flute", "drum", "#8ff0d2"],
        ["pluck", "crab", "#ff8a5a"], ["violin", "temple", "#ffd98a"], ["glass_bell", "bird", "#9be9ff"], ["cello", "mushroom", "#7fc7ff"]
      ];
      for (const [instrument, shape, color] of looks) {
        await fill(shoot.page, `[data-testid=look-${instrument}] select`, shape);
        await fill(shoot.page, `[data-testid=look-${instrument}] input`, color);
        await shoot.roll(0.6);
      }
    }
  },

  // The opening of the Ode to Joy, note after note.
  melody: {
    page: "melody",
    subject: ".roll-wrap .cell",
    css: `.roll-wrap { ${FULL} padding: 8px 14px 0 0 !important } .cell { height: 28px !important; min-height: 0 !important }`,
    still: 5.9,
    async shoot(shoot) {
      const { page } = shoot;
      await page.evaluate(() => document.querySelectorAll<HTMLElement>(".cell.active").forEach((cell) => cell.click()));
      await shoot.point(120, 120);
      await shoot.roll(0.3);
      for (const [step, row] of [8, 8, 7, 5, 5, 7, 8, 10, 12, 12, 10, 8, 8, 10, 10].entries()) {
        await shoot.glide(await middle(page, `.roll-row:nth-child(${row + 1}) .cell`, step), 0.2);
        await shoot.tap();
        await shoot.roll(0.07);
      }
      await shoot.hideHand();
      await shoot.roll(1);
    }
  },

  // The only page whose words can be read on film.
  "corpus.fr": ratings("fr-FR"),
  "corpus.en": ratings("en-US")
};

// ─── Making them ─────────────────────────────────────────────────────────

function ffmpeg(input: Buffer, args: string[]) {
  const { status, stderr, error } = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", ...args], { input });
  if (status !== 0) throw error ?? new Error(String(stderr));
}

async function main() {
  const asked = process.argv.slice(2);
  const unknown = asked.find((name) => !FILMS[name]);
  if (unknown) throw new Error(`No film called "${unknown}". There are: ${Object.keys(FILMS).join(", ")}`);
  mkdirSync(OUT, { recursive: true });

  await build({ logLevel: "error", build: { outDir: SITE, emptyOutDir: true } });
  const server = await preview({ logLevel: "error", build: { outDir: SITE }, preview: { host: "127.0.0.1" } });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
  try {
    for (const [name, film] of Object.entries(FILMS)) {
      if (asked.length > 0 && !asked.includes(name)) continue;
      const { css, locale = "en-US", view = { width: WIDTH, height: HEIGHT }, still, crf = 36 } = film;
      // Filmed twice as large and scaled down, for clean edges.
      const context = await browser.newContext({ viewport: view, deviceScaleFactor: (WIDTH * 2) / view.width, locale });
      const page = await context.newPage();
      await film.before?.(page);
      await page.clock.install();
      await page.goto(`${server.resolvedUrls!.local[0]}studio/#/${film.page}`);
      await page.waitForSelector(film.subject, { state: "attached" });
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 500));
      await page.addStyleTag({
        content: `${css}
          #hand { position: fixed; z-index: 99; inset: 0 auto auto 0; width: ${view.width * 0.053}px; aspect-ratio: 1; margin: ${view.width * -0.0265}px; border: 2px solid #fff; border-radius: 50%; background: rgba(255, 255, 255, 0.28); box-shadow: 0 0 14px rgba(0, 0, 0, 0.45); opacity: 0; pointer-events: none }
          #hand.down { background: rgba(255, 255, 255, 0.7); scale: 0.82 }`
      });
      await page.evaluate(() => {
        document.body.insertAdjacentHTML("beforeend", "<i id=hand></i>");
        window.dispatchEvent(new Event("resize")); // the stage has just taken its film size
      });
      const shoot = new Shoot(page);
      await shoot.skip(1);
      await film.shoot(shoot);
      await context.close();

      const { frames } = shoot;
      const size = `scale=${WIDTH}:${HEIGHT}:flags=lanczos`;
      const fades = `fade=in:0:${FADE}:color=${NIGHT},fade=out:${frames.length - FADE}:${FADE}:color=${NIGHT}`;
      ffmpeg(Buffer.concat(frames), ["-vf", `${size},${fades}`, "-c:v", "libsvtav1", "-preset", "3", "-crf", String(crf), "-g", "999", "-pix_fmt", "yuv420p", "-f", "avif", `${OUT}/${name}.avif`]);
      ffmpeg(frames[Math.round(still * FPS)], ["-vf", size, "-frames:v", "1", "-q:v", "4", `${OUT}/${name}.jpg`]);
      console.log(`${name}: ${(frames.length / FPS).toFixed(1)} s`);
    }
  } finally {
    await browser.close();
    await server.close();
    rmSync(SITE, { recursive: true, force: true });
  }
}

await main();
