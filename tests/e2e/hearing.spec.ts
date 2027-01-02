import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { parseMidiArrayBuffer } from "../../src/music/midi";
import { played, soundOf, TUNE, wavOf } from "../unit/band";
import { holdInstruments, onInstruments } from "./instruments";

const LEAD = 0.3;
const TWICE = played(2);
const recording = { name: "my_band.wav", mimeType: "audio/wav", buffer: Buffer.from(wavOf(soundOf(TWICE, { lead: LEAD }))) };
const SUNG = 2 * TUNE.melody.length;

const melody = (page: Page) => page.getByRole("listitem").filter({ has: page.getByTestId("hearing-melody") });
const place = (page: Page) => page.getByTestId("hearing-seek").inputValue().then(Number);

/** Gives the recording to the page of the island, and waits until all of it is heard. */
async function hearBand(page: Page) {
  await page.goto("/studio/#/music");
  await page.getByTestId("add-midi").setInputFiles(recording);
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });
}

/** Touches the sky where a note is drawn, while the song is at its start. */
async function touchNote(page: Page, { start, midi }: { start: number; midi: number }) {
  const { x, y, width, height } = (await page.getByTestId("hearing-sky").boundingBox())!;
  const pitches = TWICE.map((note) => note.midi);
  const [low, high] = [Math.min(...pitches) - 2, Math.max(...pitches) + 2];
  await page.mouse.click(x + (LEAD + start + 0.1) * 90, y + ((high - midi + 0.5) / (high - low + 1)) * height);
  expect(width).toBeGreaterThan(400);
}

test("a recording is heard note by note, corrected by hand, and grows into an island", async ({ page }) => {
  await hearBand(page);
  await expect(page.getByTestId("hearing-status")).toHaveText(/^6\d .*120/);
  await expect(melody(page)).toContainText(`${SUNG} notes`);

  // A touch takes a note away, another one brings it back.
  await page.waitForTimeout(1500); // the view closes in on the notes
  await touchNote(page, TUNE.melody[1]);
  await expect(melody(page)).toContainText(`${SUNG - 1} notes`);
  await touchNote(page, TUNE.melody[1]);
  await expect(melody(page)).toContainText(`${SUNG} notes`);

  await page.getByTestId("hearing-play").click();
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(1);
  await page.getByTestId("hearing-play").click();

  // A voice that rests is not in the song.
  await page.getByTestId("hearing-bass").click();
  await expect(page.getByTestId("hearing-bass")).toHaveAttribute("aria-pressed", "false");
  const saved = page.waitForEvent("download");
  await page.getByTestId("hearing-download").click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe("my band.mid");
  const { tempo, events } = parseMidiArrayBuffer(new Uint8Array(await readFile(await file.path())).buffer);
  expect(Math.round(tempo)).toBe(120);
  expect([...new Set(events.map(({ instrument }) => instrument))].sort()).toEqual(["piano", "violin"]);

  await page.getByTestId("hearing-keep").click();
  await expect(page.getByTestId("hearing")).toHaveCount(0);
  await expect(page.getByTestId("song-choices").getByRole("listitem").filter({ has: page.locator("input:checked") })).toHaveText(/my band/);
  await expect(page.getByTestId("ask-hint")).toContainText("2");
  await page.getByTestId("grow").click();
  await expect(page.getByTestId("verdict")).toHaveAttribute("data-state", "good", { timeout: 60_000 });
});

test("a file that nobody can hear says so, and leaves the page as it was", async ({ page }) => {
  const name = "the_last_concert_of_the_year_mixed_and_mastered_for_good.mp3";
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/studio/#/midi");
  const songs = page.getByTestId("midi-library").getByRole("listitem");
  await expect(songs).toHaveCount(5);
  await page.getByTestId("midi-file").setInputFiles([
    { name, mimeType: "audio/mpeg", buffer: Buffer.from("not a sound") },
    { name: "silence.wav", mimeType: "audio/wav", buffer: Buffer.from(wavOf(new Float32Array(44_100))) }
  ]);
  const hearing = page.getByTestId("hearing");
  await expect(hearing.getByRole("alert")).toContainText(name);
  expect(await hearing.evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)).toBe(0);
  await page.keyboard.press("Escape");
  await expect(hearing.getByRole("alert")).toContainText("silence.wav", { timeout: 30_000 });
  await expect(page.getByTestId("hearing-mp3")).toBeEnabled();
  await page.getByTestId("hearing-close").click();
  await expect(hearing).toHaveCount(0);
  await expect(songs).toHaveCount(5);
});

test("the notes can be reached and corrected with the keyboard alone", async ({ page }) => {
  await page.goto("/studio/#/music");
  const door = page.getByTestId("add-midi");
  await door.focus();
  await door.setInputFiles(recording);
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });

  const sky = page.getByTestId("hearing-sky");
  const told = page.getByTestId("hearing-note");
  for (let step = 0; step < 4 && !(await sky.evaluate((element) => element === document.activeElement)); step++) await page.keyboard.press("Tab");
  await expect(sky).toBeFocused();

  // The band begins together, from a low do to a high mi: that one belongs to the melody.
  await page.keyboard.press("ArrowRight");
  for (let step = 0; step < 4; step++) await page.keyboard.press("ArrowDown");
  await expect(told).toHaveText(/^(Do|C) 3.*0:00/);
  for (let step = 0; step < 4 && !/ 5/.test(await told.innerText()); step++) await page.keyboard.press("ArrowUp");
  await expect(told).toHaveText(/^(Mi|E) 5.*0:00/);
  const first = await told.innerText();
  await page.keyboard.press("Enter");
  await expect(melody(page)).toContainText(`${SUNG - 1} notes`);
  await expect(told).not.toHaveText(first);
  await page.keyboard.press("Enter");
  await expect(melody(page)).toContainText(`${SUNG} notes`);
  await expect(told).toHaveText(first);
  for (let step = 0; step < 9 && (await place(page)) < 0.7; step++) await page.keyboard.press("ArrowRight");
  expect(Math.abs((await place(page)) - LEAD - TUNE.melody[1].start)).toBeLessThan(0.06);

  // The space bar plays from there, wherever one is.
  await page.keyboard.press(" ");
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(1.5);
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowLeft");
  expect(await place(page)).toBeGreaterThan(1);

  // One comes back to where one was.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("hearing")).toHaveCount(0);
  await expect(door).toBeFocused();
});

test("after a cut, the song begins anew for the keys and for what is told", async ({ page }) => {
  await hearBand(page);
  const edge = page.getByTestId("hearing-from");
  await edge.focus();
  for (let second = 0; second < 3; second++) await page.keyboard.press("PageUp");
  await expect(edge).toHaveAttribute("aria-valuenow", "3");
  await page.keyboard.press(" ");
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(3.2);
  await page.keyboard.press(" ");

  await page.getByTestId("hearing-seek").focus();
  for (const key of ["Home", "Home", "ArrowRight"]) await page.keyboard.press(key);
  expect(await place(page)).toBeCloseTo(3.05, 2);
  for (const key of ["End", "ArrowRight", "ArrowLeft"]) await page.keyboard.press(key);
  expect(await place(page)).toBeLessThan(Number(await page.getByTestId("hearing-to").getAttribute("aria-valuenow")));

  await page.keyboard.press("Home");
  await page.getByTestId("hearing-sky").focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("hearing-note")).toContainText("0:00");
});

test("after a while away, the notes that were missed are not played all at once", async ({ page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    const sounds = Object.assign(window, { sounds: 0 });
    AudioBufferSourceNode.prototype.start = function (...said) {
      sounds.sounds++;
      return start.apply(this, said);
    };
  });
  await hearBand(page);
  await page.getByTestId("hearing-play").click();
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(1);
  // The page sleeps, and the recording goes on.
  const atOnce = await page.evaluate(async () => {
    const counter = window as unknown as { sounds: number };
    const before = counter.sounds;
    for (const from = performance.now(); performance.now() - from < 4000; );
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
    return counter.sounds - before;
  });
  expect(await place(page)).toBeGreaterThan(4);
  expect(atOnce).toBeLessThan(6);
});

test("the original can be heard without the instruments, and the page says when they are missing", async ({ page }) => {
  let online = false;
  await onInstruments(page, (route) => (online ? route.continue() : route.abort()));
  await hearBand(page);
  const hearing = page.getByTestId("hearing");
  const play = page.getByTestId("hearing-play");
  await play.click();
  await expect(hearing.getByRole("alert")).toBeVisible();
  expect(await place(page)).toBe(0);

  const modes = hearing.getByRole("radiogroup");
  await modes.locator("label").first().click();
  await play.click();
  await expect(hearing.getByRole("alert")).toHaveCount(0);
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(0.5);

  // The notes join in when they can.
  await modes.locator("label").last().click();
  await expect(hearing.getByRole("alert")).toBeVisible();
  online = true;
  await modes.locator("label").first().click();
  await modes.locator("label").last().click();
  await expect(hearing.getByRole("alert")).toHaveCount(0);

  // A browser may keep the page one leaves, and show it again as it was.
  await expect(play).toHaveAccessibleName("Pause");
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
  await expect(play).toHaveAccessibleName("Play");
});

test("a click on play is answered while the instruments are on their way", async ({ page }) => {
  const arrive = await holdInstruments(page);
  await hearBand(page);
  const play = page.getByTestId("hearing-play");
  await play.click();
  await expect(play).toHaveAttribute("aria-busy", "true");
  await expect(page.getByTestId("hearing").locator(".player time")).not.toContainText("0:00");
  arrive();
  await expect.poll(() => place(page), { timeout: 20_000 }).toBeGreaterThan(0.2);
  await expect(play).toHaveAttribute("aria-busy", "false");
});

test("a file dropped on the page of the songs is heard there, and its own song waits", async ({ page }) => {
  const arrive = await holdInstruments(page);
  await page.goto("/studio/#/midi");
  await expect(page.getByTestId("midi-library").getByRole("listitem")).toHaveCount(5);
  await page.getByTestId("midi-play").click();

  const files = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(new File(["not a sound"], "broken.mp3", { type: "audio/mpeg" }));
    return data;
  });
  await page.dispatchEvent("body", "dragover", { dataTransfer: files });
  await expect(page.locator(".dropping")).toBeVisible();
  await page.dispatchEvent("body", "drop", { dataTransfer: files });
  await expect(page.locator(".dropping")).toHaveCount(0);
  await expect(page.getByTestId("hearing").getByRole("alert")).toContainText("broken.mp3");

  // The song asked for before the panel opened does not start behind it.
  arrive();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  expect(Number(await page.getByTestId("midi-seek").inputValue())).toBe(0);
});

test("a song is not too long because it begins softly", async ({ page }) => {
  // Frames of an MP3 without a sound in them. Judged by its first five seconds, this minute and a half would last a quarter of an hour.
  const frames = (count: number, pace: number, size: number) => Array.from({ length: count }, () => Buffer.concat([Buffer.from([0xff, 0xfb, pace << 4, 0]), Buffer.alloc(size - 4)]));
  const buffer = Buffer.concat([...frames(200, 1, 104), ...frames(3400, 14, 1044)]);
  await page.goto("/studio/#/midi");
  await page.getByTestId("midi-file").setInputFiles({ name: "soft.mp3", mimeType: "audio/mpeg", buffer });
  const alert = page.getByTestId("hearing").getByRole("alert");
  await expect(alert).toContainText("soft.mp3", { timeout: 40_000 });
  await expect(alert).not.toContainText("10");
});

test("the song of a film is heard too", async ({ page }) => {
  await page.goto("/studio/#/midi");
  await page.getByTestId("midi-file").setInputFiles("tests/e2e/band.mov");
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });
  await expect(page.getByTestId("hearing-name")).toHaveValue("band");
  await expect(melody(page)).toContainText(`${TUNE.melody.length} notes`);
});

test("a film that would not fit in the memory says so", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(File.prototype, "size", { get: () => 6e8 }));
  await page.goto("/studio/#/midi");
  await page.getByTestId("midi-file").setInputFiles({ name: "holiday.webm", mimeType: "video/webm", buffer: Buffer.from("pictures") });
  await expect(page.getByTestId("hearing").getByRole("alert")).toHaveText(/holiday\.webm.*500 MB/);
});

test("a phone held flat has room for the whole song on one line, once it is heard", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/studio/#/midi");
  await page.getByTestId("midi-file").setInputFiles("tests/e2e/band.mov");
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });
  const painted = () =>
    page.locator(".hearing .strip canvas").evaluate((canvas: HTMLCanvasElement) => canvas.width > 0 && canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data.some((value, at) => at % 4 === 3 && value > 0));
  await expect.poll(painted).toBe(true);
});

test("a sound where nothing stands out shows every note there may be, and says so", async ({ page }) => {
  // A noise like rain, in which the ear has a doubt four times.
  let last = 9;
  const rain = Float32Array.from({ length: 12 * 22050 }, () => (last = (last * 48271) % 2147483647) / 2147483647 - 0.5);
  await page.goto("/studio/#/music");
  await page.getByTestId("add-midi").setInputFiles({ name: "rain.wav", mimeType: "audio/wav", buffer: Buffer.from(wavOf(rain.map((value) => 0.6 * value))) });
  await expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 60_000 });
  await expect(page.getByTestId("hearing").getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("hearing-detail")).toHaveValue("1");
  await expect(page.getByTestId("hearing-status")).toHaveText(/^[1-9]/);
});

test("the MP3 follows the cut and the MIDI keeps the YouTube source", async ({ page }) => {
  await page.goto("/studio/#/midi");
  await page.getByTestId("midi-file").setInputFiles(recording);
  const heard = () => expect(page.getByTestId("hearing")).toHaveAttribute("data-phase", "heard", { timeout: 30_000 });
  await heard();
  const save = async (id: string, filename: string) => {
    const saved = page.waitForEvent("download");
    await page.getByTestId(id).click();
    const file = await saved;
    expect(file.suggestedFilename()).toBe(filename);
    return readFile(await file.path());
  };
  const link = page.getByTestId("hearing-youtube");
  const url = "https://www.youtube.com/watch?v=a-B_c1234_5&t=42";
  await link.fill("https://youtube.com.example.org/watch?v=a-B_c1234_5");
  await expect(page.getByTestId("hearing-download")).toBeDisabled();
  await link.fill("https://youtu.be/a-B_c1234_5?list=x&t=42");
  await page.getByTestId("hearing-from").press("PageUp");
  const duration = Number(await page.getByTestId("hearing-to").getAttribute("aria-valuenow")) - 1;
  const audio = await save("hearing-mp3", "my band.mp3");
  const seconds = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    return (await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer)).duration;
  }, audio.toString("base64"));
  expect(Math.abs(seconds - duration)).toBeLessThan(0.1);
  const midi = await save("hearing-download", "my band.mid");
  expect(parseMidiArrayBuffer(new Uint8Array(midi).buffer).youtubeUrl).toBe(url);
  await page.getByTestId("hearing-keep").click();
  await expect(page.getByTestId("midi-youtube")).toHaveAttribute("href", url);

  // The uncut MP3 is copied byte for byte, and does not inherit the previous source.
  await page.getByTestId("midi-file").setInputFiles({ name: "copy.mp3", mimeType: "audio/mpeg", buffer: audio });
  await heard();
  await expect(link).toHaveValue("");
  expect((await save("hearing-mp3", "copy.mp3")).equals(audio)).toBe(true);
});

test("a solo becomes editable vocal notes with lyrics and a reusable choir score", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (r.url().includes("huggingface.co")) errors.push("Unexpected model download"); });
  const id = (name: string) => page.getByTestId(name);
  const signal = Float32Array.from({length: 22050 * 4}, (_, i) => {
    const t = i / 22050;
    return t % 1 > 0.86 ? 0 : 0.25 * Math.sin(2 * Math.PI * [220, 247, 277, 294][Math.floor(t)] * t);
  });
  await page.goto("/studio/#/midi");
  await id("midi-file").setInputFiles({name:"Solo.wav", mimeType:"audio/wav", buffer:Buffer.from(wavOf(signal))});
  await id("vocal-panel").locator("summary").first().click();
  await id("vocal-transcribe").click();
  await expect(id("vocal-panel")).toContainText("4 notes");
  await expect(id("vocal-some")).toBeDisabled();
  await id("vocal-solo").click();
  await expect(id("vocal-solo")).toHaveAttribute("aria-pressed", "true");
  await id("vocal-solo").click();
  const voice = page.waitForEvent("download");
  await id("vocal-wav").click();
  const wav = await readFile(await (await voice).path());
  expect(wav.subarray(0,4).toString()).toBe("RIFF");
  expect(wav.length).toBe(4*44100*2+44);
  await id("vocal-edit").click();
  await expect(id("voice-neural")).toHaveAttribute("aria-pressed","true");
  await id("lyrics").fill("We sing on time");
  await id("align-lyrics").click();
  await id("choir-colour").press("ArrowRight");
  await id("apply-choir").click();
  await expect(id("vocal-panel")).toContainText("Score saved");
  await id("hearing-youtube").fill("https://youtu.be/a-B_c1234_5");
  await id("vocal-include").check();
  for (const button of ["vocal-midi", "hearing-download"]) {
    const saved = page.waitForEvent("download");
    await id(button).click();
    const data = await readFile(await (await saved).path());
    const score = parseMidiArrayBuffer(new Uint8Array(data).buffer);
    expect(score.youtubeUrl).toBe("https://www.youtube.com/watch?v=a-B_c1234_5");
    expect(score.tracks?.some(t => t.notes.map(n => n.midi).join() === "57,59,61,62")).toBe(true);
    expect(data.toString()).toContain("sing");
  }
  await id("hearing-from").press("PageUp");
  await expect(id("vocal-edit")).toHaveCount(0);
  await page.goto("/studio/#/compose");
  await page.getByText("Solo · Vocals",{exact:true}).first().click();
  await id("choir").click();
  await expect(id("lyrics")).toHaveValue("We sing on time");
  expect(errors).toEqual([]);
});

test("a cancelled or unavailable model leaves the recording and local transcription usable", async ({ page }) => {
  const by = (id: string) => page.getByTestId(id);
  await hearBand(page);
  await by("vocal-panel").locator("summary").first().click();
  await page.context().route("https://huggingface.co/**", route => route.abort("internetdisconnected"));
  try {
    // Stop the job immediately, before audio decoding or model loading finishes.
    await by("vocal-separate").evaluate(async (button: HTMLButtonElement) => {
      button.click();
      await Promise.resolve();
      document.querySelector<HTMLButtonElement>('[data-testid="vocal-cancel"]')!.click();
    });
    await expect(by("vocal-separate")).toBeEnabled();
    await expect(by("vocal-panel").getByRole("alert")).toHaveCount(0);
    await by("vocal-separate").click();
    await expect(by("vocal-panel").getByRole("alert")).toBeVisible();
    await by("vocal-transcribe").click();
    await expect(by("vocal-wav")).toBeEnabled();
    await expect(by("hearing-mp3")).toBeEnabled();
    await expect(by("hearing-download")).toBeEnabled();
  } finally {
    await page.context().unroute("https://huggingface.co/**");
  }
});
