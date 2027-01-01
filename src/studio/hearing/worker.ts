import { memoryOf, type Heard } from "../../hearing/heard";
import { hear, understand } from "../../hearing/listen";
import type { Understood } from "../../hearing/understood";

/** Listen to two seconds of sound, or make sense of all that was heard. */
export type Task = { window: Float32Array } | { heard: Heard };
/** What was heard comes back with the sense made of it: someone may want to look at a part of it again. */
export type Found = { understood: Understood; heard: Heard };
export type Answer = { heard: Heard } | Found | { error: string };

self.onmessage = ({ data }: MessageEvent<Task>) => {
  const answer = (message: Answer, moved: Transferable[] = []) => (self as unknown as Worker).postMessage(message, moved);
  try {
    if ("heard" in data) return answer({ understood: understand(data.heard), heard: data.heard }, memoryOf(data.heard));
    const heard = hear(data.window);
    answer({ heard }, memoryOf(heard));
  } catch (caught) {
    answer({ error: caught instanceof Error ? caught.message : String(caught) });
  }
};
