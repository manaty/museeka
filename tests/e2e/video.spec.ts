import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test as base, type BrowserContext, type Page } from "@playwright/test";
import { played, soundOf, TUNE, wavOf } from "../unit/band";

/** An advertisement, then a song, at the rate of a video: a slower sound breaks up when the computer is busy, before anyone listens to it. */
const RATE = 48_000;
const SONG_AT = 3;
const jingle = [72, 79, 76, 84, 79, 88].map((midi, turn) => ({ start: 0.37 * turn, end: 0.37 * turn + 0.3, midi, velocity: 0.8 }));
const song = played(2).map((note) => ({ ...note, start: note.start + SONG_AT, end: note.end + SONG_AT }));
const SOUND = Buffer.from(wavOf(soundOf([...jingle, ...song], { lead: 0, rate: RATE }), RATE));

/** Shares a page for real, and its sound: only the whole browser can, and only when it is not told to keep quiet. It takes the page of that name without asking. */
const sharing = (name: string) => ({ ignoreDefaultArgs: ["--mute-audio"], args: [`--auto-select-tab-capture-source-by-title=${name}`, "--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream"] });

/** A site where a video starts as soon as its page is open, and which lets go of the page it was opened from. */
const test = base.extend<{ clip: { address: string; visits: number } }>({
  clip: async ({}, use) => {
    const clip = { address: "", visits: 0 };
    const site = createServer((request, answer) => {
      if (request.url === "/sound.wav") return answer.writeHead(200, { "content-type": "audio/wav", "content-length": SOUND.length }).end(SOUND);
      if (request.url === "/watch") clip.visits++;
      answer.writeHead(200, { "content-type": "text/html", "cross-origin-opener-policy": "same-origin-allow-popups" }).end("<!doctype html><title>A song</title><audio src=/sound.wav autoplay controls></audio>");
    });
    await new Promise<void>((resolve) => site.listen(0, "127.0.0.1", resolve));
    clip.address = `http://127.0.0.1:${(site.address() as AddressInfo).port}/watch`;
    await use(clip);
    site.close();
    site.closeAllConnections();
  }
});
test.use({ channel: "chromium", launchOptions: sharing("for Museeka") });

/** How many notes the melody has. */
const sung = async (page: Page) => Number((await page.getByRole("listitem").filter({ has: page.getByTestId("hearing-melody") }).innerText()).match(/(\d+) notes/)?.[1]);

/** Pastes the link of the video, and gives the small window that opens for it. */
async function paste(page: Page, context: BrowserContext, address: string): Promise<Page> {
  await page.getByTestId("video-link").fill(address);
  const opened = context.waitForEvent("page");
  await page.getByTestId("video-listen").click();
  return opened;
}

/** Where the small window begins in the page, from the left: it stands in its corner. And where something else ends. */
const leftOf = async (small: Page, page: Page) => (await page.evaluate(() => innerWidth)) - (await small.evaluate(() => outerWidth));
const endOf = (page: Page, part: string) => page.locator(part).evaluate((element) => element.getBoundingClientRect().right);
/** Where the sound that just came in is drawn. */
const newestOf = (page: Page) =>
  page.getByTestId("hearing-sky").evaluate((sky: HTMLCanvasElement) => {
    const line = sky.getContext("2d")!.getImageData(0, Math.round(sky.height / 2), sky.width, 1).data;
    let last = sky.width - 1;
    while (last > 0 && line[4 * last + 3] === 0) last--;
    return sky.getBoundingClientRect().left + (last / sky.width) * sky.clientWidth;
  });

/** Another answer of the browser when a page has to be shared: a page all white, that plays one long note. */
const answering = (page: Page, answer: "refused" | "silent" | "another" | "never") =>
  page.addInitScript((answer) => {
    if (answer === "never") return void Reflect.deleteProperty(MediaDevices.prototype, "getDisplayMedia");
    const shared = Object.assign(window, { answer, shared: new MediaStream() });
    MediaDevices.prototype.getDisplayMedia = async () => {
      if (shared.answer === "refused") throw new DOMException("", "NotAllowedError");
      const canvas = document.createElement("canvas");
      const pen = canvas.getContext("2d")!;
      setInterval(() => {
        pen.fillStyle = "white";
        pen.fillRect(0, 0, canvas.width, canvas.height);
      }, 100);
      shared.shared = canvas.captureStream();
      if (shared.answer === "silent") return shared.shared;
      const context = new AudioContext();
      const note = context.createOscillator();
      const out = context.createMediaStreamDestination();
      note.connect(out);
      note.start();
      shared.shared.addTrack(out.stream.getAudioTracks()[0]);
      return shared.shared;
    };
  }, answer);

test("a video is heard from its link while it plays, and its song is cut out, named and kept", async ({ page, context, clip }) => {
  await page.goto("/studio/#/midi");
  const small = await paste(page, context, clip.address);
  await expect(small).toHaveTitle("The video, for Museeka");
  await expect(page.getByTestId("video-share")).toBeFocused();
  expect(clip.visits).toBe(0);
  const left = await leftOf(small, page);
  for (const part of ["#joining-title", "#joining-hint", ".joining .main", ".joining .aside"]) expect(await endOf(page, part)).toBeLessThan(left);

  // The video waits for someone to listen.
  await page.getByTestId("video-share").click();
  const hearing = page.getByTestId("hearing");
  await expect(hearing).toHaveAttribute("data-phase", "hearing");
  await expect(page.getByTestId("video")).toHaveCount(0);
  await expect(small).toHaveURL(clip.address);
  await page.getByTestId("hearing-name").fill("My band");
  await expect(page.getByTestId("hearing-status")).toContainText("0:04");

  // Its window hides neither what there is to read nor the sound that comes in.
  expect(await endOf(page, ".hearing .player .aside")).toBeLessThan(left);
  await expect(page.getByTestId("hearing-status")).toContainText("0:12", { timeout: 10_000 });
  expect(Math.abs((await newestOf(page)) - left)).toBeLessThan(40);

  // It ends with the music, a few seconds later.
  await expect(hearing).toHaveAttribute("data-phase", "heard", { timeout: 40_000 });
  await expect(hearing.getByRole("alert")).toHaveCount(0);
  const seconds = Number(await page.getByTestId("hearing-seek").getAttribute("max"));
  expect(Math.abs(seconds - SONG_AT - 16 - 0.5)).toBeLessThan(1);
  const SUNG = 2 * TUNE.melody.length;
  expect(await sung(page)).toBeGreaterThan(SUNG + 2);

  // The advertisement goes away, and what is left begins with the song.
  const edge = page.getByTestId("hearing-from");
  await edge.focus();
  for (let second = 0; second < SONG_AT; second++) await page.keyboard.press("PageUp");
  await page.keyboard.press("ArrowLeft");
  await expect(edge).toHaveAttribute("aria-valuenow", /^2\.9/);
  await expect.poll(async () => Math.abs((await sung(page)) - SUNG)).toBeLessThan(3);
  await expect(page.getByTestId("hearing-status")).toContainText("120");

  await page.getByTestId("hearing-keep").click();
  await expect(hearing).toHaveCount(0);
  await expect(page.getByTestId("midi-library").getByRole("listitem").last()).toHaveText(/My band.*0:1[56]/);
});

test("a share that is refused or has no sound says so, and the microphone can do instead", async ({ page, context, clip }) => {
  await context.grantPermissions(["microphone"]);
  await answering(page, "refused");
  await page.goto("/studio/#/midi");
  const small = await paste(page, context, clip.address);
  const alert = page.getByTestId("video").getByRole("alert");
  await expect(page.getByTestId("video-hear")).toHaveCount(0);
  await page.getByTestId("video-share").click();
  await expect(alert).toContainText("Nothing was shared");
  await page.evaluate(() => Object.assign(window, { answer: "silent" }));
  await page.getByTestId("video-share").click();
  await expect(alert).toContainText("without its audio");
  expect(await page.evaluate(() => (window as unknown as { shared: MediaStream }).shared.getTracks().map(({ readyState }) => readyState))).toEqual(["ended"]);
  expect(clip.visits).toBe(0);

  await page.getByTestId("video-hear").click();
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "hearing");
  await expect(small).toHaveURL(clip.address);
});

test("another page that is shared is listened to where it is, until the visitor leaves", async ({ page, context, clip }) => {
  await answering(page, "another");
  await page.goto("/studio/#/music");
  const small = await paste(page, context, clip.address);
  await page.getByTestId("video-share").click();
  const hearing = page.getByTestId("hearing");
  await expect(page.getByTestId("hearing-status")).toContainText("0:02");
  expect(small.isClosed()).toBe(true);
  expect(clip.visits).toBe(0);

  // What was recorded is nowhere else: one is asked twice before it is lost.
  await page.keyboard.press("Escape");
  await expect(hearing.getByRole("alert")).toContainText("once more");
  await page.keyboard.press("Escape");
  await expect(hearing).toHaveCount(0);
  await expect(page.getByTestId("video-listen")).toBeFocused();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: MediaStream }).shared.getTracks().map(({ readyState }) => readyState))).toEqual(["ended", "ended"]);
});

test("whoever leaves while the recording begins is not listened to", async ({ page, context, clip }) => {
  await answering(page, "another");
  await page.addInitScript(() => {
    const add = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = async function (...said) {
      await new Promise<void>((resolve) => Object.assign(window, { begin: resolve }));
      return add.apply(this, said);
    };
  });
  await page.goto("/studio/#/midi");
  await paste(page, context, clip.address);
  await page.getByTestId("video-share").click();
  await page.waitForFunction(() => "begin" in window);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("video")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { begin: () => void }).begin());
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: MediaStream }).shared.getTracks().map(({ readyState }) => readyState))).toEqual(["ended", "ended"]);
  await expect(page.getByTestId("hearing")).toHaveCount(0);
});

test("a small window that the browser holds back, or that is closed, can be opened again", async ({ page, context, clip }) => {
  await page.addInitScript(() => {
    const open = window.open;
    let times = 0;
    window.open = (...said) => (times++ === 0 ? null : open.apply(window, said));
  });
  await page.goto("/studio/#/midi");
  await page.getByTestId("video-link").fill("my song");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("not a link");
  await page.getByTestId("video-link").fill(clip.address);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveCount(0);
  const again = page.getByTestId("video-open");
  await expect(again).toBeFocused();
  let opened = context.waitForEvent("page");
  await again.click();
  await (await opened).close();
  await expect(again).toBeVisible();
  opened = context.waitForEvent("page");
  await again.click();
  const small = await opened;
  await expect(page.getByTestId("video-share")).toBeVisible();

  // It does not stay behind when the visitor changes their mind.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("video")).toHaveCount(0);
  await expect(page.getByTestId("video-link")).toBeFocused();
  await expect.poll(() => small.isClosed()).toBe(true);
});

test("where no page can be listened to, the video starts once the microphone is open", async ({ page, context, clip }) => {
  await answering(page, "never");
  await page.goto("/studio/#/midi");
  const small = await paste(page, context, clip.address);
  await expect(page.getByTestId("video-share")).toHaveCount(0);
  await page.getByTestId("video-hear").click();
  await expect(page.getByTestId("video").getByRole("alert")).toContainText("microphone is off");
  expect(clip.visits).toBe(0);
  await context.grantPermissions(["microphone"]);
  await page.getByTestId("video-hear").click();
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "hearing");
  await expect(small).toHaveURL(clip.address);
  await expect(page.getByTestId("hearing-status")).toContainText("0:02");
});

test.describe("on a tablet", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 }, permissions: ["microphone"] });

  test("the video plays on another device, and the microphone hears it until the visitor says that it is over", async ({ page, context, clip }) => {
    await answering(page, "never");
    await page.goto("/studio/#/midi");
    await page.getByTestId("video-link").fill(clip.address);
    await page.getByTestId("video-listen").tap();
    await expect(page.getByTestId("video")).toContainText("another device");
    expect(context.pages()).toHaveLength(1);
    await page.getByTestId("video-hear").tap();
    await expect(page.getByTestId("hearing-status")).toContainText("0:03");
    await page.getByTestId("hearing-end").tap();
    await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", /heard|failed/);
  });
});
