/**
 * Minimal hash router for the Studio. Routes are stored in
 * `window.location.hash` as `#/route` or `#/route/subject`. No dependency,
 * no query params.
 */

export type Route =
  | "home"
  | "learn"
  | "compose"
  | "world"
  | "midi"
  | "melody"
  | "corpus"
  | "cloud"
  | "scene"
  | "instruments"
  | "objects"
  | "music"
  | "legacy";

const ROUTES: readonly Route[] = ["home", "learn", "compose", "world", "midi", "melody", "corpus", "cloud", "scene", "instruments", "objects", "music", "legacy"];

export function readRoute(): Route {
  if (typeof window === "undefined") return "home";
  const raw = window.location.hash.replace(/^#\/?/, "").split("/")[0] || "home";
  return (ROUTES as readonly string[]).includes(raw) ? (raw as Route) : "home";
}

/** What the page was opened on, like the song in `#/music/builtin_pachelbel`. */
export function readSubject(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return decodeURIComponent(window.location.hash.replace(/^#\/?/, "").split("/")[1] ?? "") || null;
  } catch {
    return null; // a mistyped address
  }
}

export function navigate(route: Route, subject?: string): void {
  if (typeof window === "undefined") return;
  const next = `#/${route === "home" ? "" : route}${subject ? `/${encodeURIComponent(subject)}` : ""}`;
  if (window.location.hash !== next) window.location.hash = next;
}

export function subscribe(cb: (route: Route) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb(readRoute());
  window.addEventListener("hashchange", handler);
  return () => window.removeEventListener("hashchange", handler);
}
