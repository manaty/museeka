import type { SongCheck } from "./check";
import type { Creation, GrowOrder } from "./grow";
import type { Report, Task } from "./worker";
// Inside the page, not beside it: each new version of the site takes away the files of the one before, which someone may still have open.
import IslandWorker from "./worker?worker&inline";

/** Work done off the page's own thread. Once cancelled, `done` never settles. */
export type Job<Result> = { done: Promise<Result>; cancel: () => void };

function run<Result>(task: Task, onProgress?: (share: number) => void): Job<Result> {
  const worker = new IslandWorker();
  const done = new Promise<Result>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Report>) => {
      if ("progress" in data) return onProgress?.(data.progress);
      worker.terminate();
      if ("error" in data) reject(new Error(data.error));
      else resolve(data.result as Result);
    };
    worker.onerror = ({ message }) => {
      worker.terminate();
      reject(new Error(message || "The worker could not start."));
    };
    worker.postMessage(task);
  });
  return { done, cancel: () => worker.terminate() };
}

export const growInBackground = (order: GrowOrder, onProgress: (share: number) => void): Job<Creation> => run({ grow: order }, onProgress);

export const checkInBackground = ({ scene, scores }: Creation): Job<Record<string, SongCheck>> => run({ check: { scene, scores } });
