import { checkIsland, type SongCheck } from "./check";
import { growIsland, type Creation, type GrowOrder } from "./grow";

export type Task = { grow: GrowOrder } | { check: Pick<Creation, "scene" | "scores"> };
export type Report = { progress: number } | { result: Creation | Record<string, SongCheck> } | { error: string };

const report = (message: Report) => (self as unknown as Worker).postMessage(message);

self.onmessage = ({ data }: MessageEvent<Task>) => {
  try {
    report({ result: "grow" in data ? growIsland(data.grow, (progress) => report({ progress })) : checkIsland(data.check) });
  } catch (caught) {
    report({ error: caught instanceof Error ? caught.message : String(caught) });
  }
};
