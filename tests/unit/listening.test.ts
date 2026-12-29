import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MusicEvent, MusicScore } from "../../src/core/types";
import { generateSceneFromScores } from "../../src/generation/sceneGenerator";
import { MuseekaRuntime } from "../../src/runtime/MuseekaRuntime";
import { clock, played } from "./fakeTone";

// The real audio engine; only the sound itself is faked.
vi.mock("tone", () => import("./fakeTone"));

const sounds = (time: number, notes: string[]): MusicEvent => ({
  id: `${time}`, time, duration: notes.length / 2, kind: notes.length > 1 ? "phrase" : "note", notes, velocity: 0.8, channel: 0, instrument: "piano",
  ...(notes.length > 1 && { phrase: notes.map((note, index) => ({ dt: index / 2, note, duration: 0.4, velocity: 0.8 })) })
});
const song = (id: string, events: MusicEvent[]): MusicScore => ({ id, name: id, duration: 9, tempo: 120, events });

/** From 2 s on, one object plays eight notes, half a second apart. Another plays a last one at 7 s. */
const RUN = ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"];
const written = [...RUN.map((note, index) => ({ note, time: 2 + index / 2 })), { note: "G5", time: 7 }];
const { scene } = generateSceneFromScores([song("long", [sounds(2, RUN), sounds(7, ["G5"])]), song("other", [sounds(1, ["E5"]), sounds(3, ["F5"])])], { seed: 1 });

const START = 100;

/** Someone who listens to this island. `wait` lets seconds go by, picture after picture; the two clocks may tremble a little. */
async function visit(island = scene) {
  const runtime = new MuseekaRuntime(island);
  await runtime.unlockAudio();
  runtime.setPlaying(true);
  const wait = (seconds: number, tremble = 0) => {
    for (let frame = 0; frame < Math.round(seconds * 60); frame += 1) {
      clock.now += 1 / 60 + (frame % 2 ? tremble : -tremble);
      runtime.update(1 / 60);
    }
  };
  return { runtime, wait };
}

/** Exactly these notes, each in its time to a twentieth of a second. */
function expectToHear(notes: typeof written) {
  const heard = played.map(({ note, time }) => ({ note, time: time - START })).sort((a, b) => a.time - b.time);
  expect(heard).toEqual(notes.map(({ note, time }) => ({ note, time: expect.closeTo(time, 1) })));
}

describe("an object that plays for several seconds", () => {
  beforeEach(() => {
    played.length = 0;
    clock.now = START;
  });

  it.each([0.5, 1, 1.5])("keeps time at speed %s", async (speed) => {
    const { runtime, wait } = await visit();
    runtime.setSpeed(speed);
    wait(9 / speed);
    expectToHear(written.map(({ note, time }) => ({ note, time: time / speed })));
  });

  it("keeps time when the clocks of the sound and of the pictures tremble", async () => {
    const { wait } = await visit();
    wait(9, 0.01);
    const gaps = played.slice(1, RUN.length).map(({ time }, index) => time - played[index].time);
    for (const gap of gaps) expect(Math.abs(gap - 0.5)).toBeLessThan(0.003);
  });

  it("falls silent when the music is paused, and goes on from there", async () => {
    const { runtime, wait } = await visit();
    wait(3.2);
    runtime.setPlaying(false);
    wait(4);
    expectToHear(written.slice(0, 3));
    runtime.setPlaying(true);
    wait(6);
    expectToHear(written.map(({ note, time }) => ({ note, time: time < 3.2 ? time : time + 4 })));
  });

  it("falls silent after a jump elsewhere", async () => {
    const { runtime, wait } = await visit();
    wait(2.7);
    runtime.seek(6.5);
    wait(2);
    expectToHear([...written.slice(0, 2), { note: "G5", time: 3.2 }]);
  });

  it("falls silent when another song begins", async () => {
    const { runtime, wait } = await visit();
    wait(2.7);
    runtime.setPath("other");
    wait(4);
    expectToHear([...written.slice(0, 2), { note: "E5", time: 3.7 }, { note: "F5", time: 5.7 }]);
  });

  it("is taken up in the middle after a jump there", async () => {
    const { runtime, wait } = await visit();
    runtime.seek(3.6);
    wait(5);
    expectToHear(written.slice(4).map(({ note, time }) => ({ note, time: time - 3.6 })));
  });

  it("goes on when the island is edited meanwhile, with nothing twice", async () => {
    const { runtime, wait } = await visit();
    for (let edit = 0; edit < 30; edit += 1) {
      wait(0.3);
      runtime.setScene({ ...scene });
    }
    expectToHear(written);
  });

  it("is heard to its end even if the flight is over", async () => {
    const { wait } = await visit({ ...scene, paths: scene.paths.map((path) => ({ ...path, duration: 3 })) });
    wait(6);
    expectToHear(written.slice(0, RUN.length));
  });
});
