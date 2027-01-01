import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepIsland } from "../../src/data/keptIsland";
import { readRoute } from "../../src/studio/router";

/** Opens the page, which remembers nothing but what the browser kept for it. */
async function visit(language = "en-US") {
  vi.resetModules();
  vi.spyOn(navigator, "language", "get").mockReturnValue(language);
  const { nextInvitation, rememberInvitation } = await import("../../src/ui/invitations");
  /** The end of so many pieces, each with an invitation that was seen. */
  const pauses = (count: number) =>
    Array.from({ length: count }, () => {
      const invitation = nextInvitation();
      rememberInvitation(invitation);
      return invitation;
    });
  return { nextInvitation, pauses };
}

const ids = (invitations: Array<{ id: string }>) => invitations.map(({ id }) => id);
const ROUND = ["island", "world", "compose", "genres", "land", "midi", "learn", "stones", "objects", "melody", "corpus"];

describe("the invitations to the Studio", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("start with making an island, then show everything else before coming back to it", async () => {
    const { pauses } = await visit();
    expect(ids(pauses(ROUND.length + 1))).toEqual([...ROUND, "island"]);
  });

  it("carry on from one visit to the next, and keep their turn until they are seen", async () => {
    (await visit()).pauses(2);
    const { nextInvitation, pauses } = await visit();
    expect([nextInvitation().id, nextInvitation().id]).toEqual(["compose", "compose"]);
    expect(ids(pauses(2))).toEqual(["compose", "genres"]);
  });

  it("do not ask for a first island from someone who has one", async () => {
    keepIsland("{}");
    const { pauses } = await visit();
    expect(ids(pauses(ROUND.length))).toEqual([...ROUND.slice(1), "world"]);
  });

  it("still take turns in a browser that keeps nothing", async () => {
    for (const method of ["getItem", "setItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("denied", "SecurityError");
      });
    }
    const { pauses } = await visit();
    expect(ids(pauses(3))).toEqual(ROUND.slice(0, 3));
  });

  it.each(["fr-FR", "en-US"])("each open a page of the Studio, with a film and words to show it (%s)", async (language) => {
    const { pauses } = await visit(language);
    const round = pauses(ROUND.length);
    for (const { id, href, film, title, text, action } of round) {
      const [page, hash] = href.split("#");
      expect(page).toBe("/studio/");
      window.location.hash = hash;
      expect(readRoute(), id).not.toBe("home");
      for (const file of [`${film}.avif`, `${film}.jpg`]) expect(existsSync(`public${file}`), file).toBe(true);
      expect(title && text && action, id).toBeTruthy();
    }
    for (const part of ["film", "title", "text", "action"] as const) expect(new Set(round.map((invitation) => invitation[part])).size, part).toBe(ROUND.length);
  });
});
