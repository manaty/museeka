import type { Heard } from "../../hearing/heard";
import { hear, understand, type Understood } from "../../hearing/listen";

/** Listen to two seconds of sound, or make sense of all that was heard. */
export type Task = { window: Float32Array } | { heard: Heard };
export type Answer = { heard: Heard } | { understood: Understood } | { error: string };

self.onmessage = ({ data }: MessageEvent<Task>) => {
  const answer = (message: Answer, moved: Transferable[] = []) => (self as unknown as Worker).postMessage(message, moved);
  try {
    if ("heard" in data) return answer({ understood: understand(data.heard) });
    const heard = hear(data.window);
    answer({ heard }, [heard.held.buffer, heard.starts.buffer, heard.levels.buffer]);
  } catch (caught) {
    answer({ error: caught instanceof Error ? caught.message : String(caught) });
  }
};
