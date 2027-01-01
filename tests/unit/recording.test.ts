import { expect, it, vi } from "vitest";
import { Recording } from "../../src/audio/Recording";

/** What is asked of each sound that plays. */
const said = vi.hoisted(() => [] as string[][]);
vi.mock("tone", () => {
  class Node {
    gain = { rampTo() {} };
    toDestination = () => this;
    dispose() {}
  }
  class ToneBufferSource {
    said: string[] = [];
    connect = () => this;

    constructor() {
      said.push(this.said);
    }

    start() {
      this.said.push("start");
      return this;
    }

    stop() {
      this.said.push("stop");
      return this;
    }

    dispose() {
      this.said.push("dispose");
    }
  }
  return { Gain: Node, ToneBufferSource, now: () => 0, immediate: () => 0 };
});

it("stops a recording before it lets it go: one that still played would stay in memory", () => {
  const recording = new Recording({ duration: 9 } as AudioBuffer);
  recording.play(0);
  recording.play(4);
  recording.dispose();
  expect(said).toEqual([
    ["start", "stop", "dispose"],
    ["start", "stop", "dispose"]
  ]);
});
