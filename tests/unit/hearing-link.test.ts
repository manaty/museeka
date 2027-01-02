import { expect, it } from "vitest";
import { readLink } from "../../src/studio/hearing/link";

const VIDEO = "https://www.youtube.com/watch?v=a-B_c1234_5";

it("finds the video in every kind of YouTube address, and leaves out the list it was in", () => {
  for (const pasted of [
    VIDEO,
    "youtube.com/watch?v=a-B_c1234_5",
    "  https://m.youtube.com/watch?app=desktop&v=a-B_c1234_5&list=PL123&index=4&pp=ygU  ",
    "https://music.youtube.com/watch?v=a-B_c1234_5&si=xyz",
    "https://youtu.be/a-B_c1234_5?si=xyz",
    "https://www.youtube.com/shorts/a-B_c1234_5",
    "https://www.youtube.com/live/a-B_c1234_5?feature=share",
    "https://www.youtube-nocookie.com/embed/a-B_c1234_5?rel=0",
    "My song https://youtu.be/a-B_c1234_5",
    "My song (https://youtu.be/a-B_c1234_5), to learn",
    "« https://youtu.be/a-B_c1234_5 ».",
    "<https://www.youtube.com/watch?v=a-B_c1234_5>"
  ]) {
    expect(readLink(pasted), pasted).toBe(VIDEO);
  }
  expect(readLink("https://www.youtube.com/embed/a-B_c1234_5?start=83")).toBe(`${VIDEO}&t=83`);
  expect(readLink("https://youtu.be/a-B_c1234_5?t=83")).toBe(`${VIDEO}&t=83`);
});

it("takes any other page as it is, and nothing that is not one", () => {
  for (const address of ["https://vimeo.com/76979871", "https://www.youtube.com/playlist?list=PL123", "https://example.org/a%20song?take=2"]) expect(readLink(address)).toBe(address);
  expect(readLink("example.org/song")).toBe("https://example.org/song");
  for (const nothing of ["", "   ", "my song", "song", "javascript:alert(1)", "file:///song.mp3"]) expect(readLink(nothing), nothing).toBeNull();
});
