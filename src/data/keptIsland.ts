/** The island made in the Studio, kept in this browser for the Studio and the player. */
const KEY = "museeka.studio.island.v1";

export function readKeptIsland(): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Cheaper than reading it, for those who only need to know. */
export function hasKeptIsland(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** False when the browser has no room for it, or allows no storage at all. */
export function keepIsland(json: string): boolean {
  try {
    window.localStorage.setItem(KEY, json);
    return true;
  } catch {
    return false;
  }
}
