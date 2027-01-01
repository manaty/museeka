const YOUTUBE = /^((www|m|music)\.)?youtube(-nocookie)?\.com$/;
const ID = /^[\w-]{11}$/;

/** The video a YouTube address leads to, whatever its shape. */
function youtubeVideo({ hostname, pathname, searchParams }: URL): string | null {
  const [first, second] = pathname.split("/").filter(Boolean);
  const id = hostname === "youtu.be" ? first : !YOUTUBE.test(hostname) ? null : first === "watch" ? searchParams.get("v") : ["shorts", "live", "embed", "v"].includes(first) ? second : null;
  return id && ID.test(id) ? id : null;
}

/** What closes the sentence around an address. */
const AROUND = /[.,;:!?»”"')\]>]+$/;

/** The address in what was pasted, if there is one. A YouTube video is taken out of its list, or the next one would play right after it. */
export function readLink(text: string): string | null {
  let address: URL;
  try {
    address = new URL((text.match(/https?:\/\/\S+/i)?.[0] ?? `https://${text.trim()}`).replace(AROUND, ""));
  } catch {
    return null;
  }
  if (!address.hostname.includes(".")) return null;
  const video = youtubeVideo(address);
  const start = address.searchParams.get("t");
  return video ? `https://www.youtube.com/watch?v=${video}${start ? `&t=${encodeURIComponent(start)}` : ""}` : address.href;
}
