import type { Page, Route } from "@playwright/test";

/** Decides what becomes of the sounds of the instruments when they are asked for. */
export const onInstruments = (page: Page, answer: (route: Route) => Promise<void>) =>
  page.route(/\.mp3/, (route) => (route.request().resourceType() === "fetch" ? answer(route) : route.continue()));

/** Holds these sounds back until the function it gives is called. */
export async function holdInstruments(page: Page): Promise<() => void> {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  await onInstruments(page, async (route) => {
    await arrived;
    await route.continue();
  });
  return arrive;
}
