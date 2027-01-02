const YOUTUBE = /^((www|m|music)\.)?youtube(-nocookie)?\.com$/;
const ID = /^[\w-]{11}$/;

/** The video a YouTube address leads to, whatever its shape. */
function youtubeVideo({ hostname, pathname, searchParams }: URL): string | null {
  const [first, second] = pathname.split("/").filter(Boolean);
  const id = hostname === "youtu.be" ? first : !YOUTUBE.test(hostname) ? null : first === "watch" ? searchParams.get("v") : ["shorts", "live", "embed", "v"].includes(first) ? second : null;
  return id && ID.test(id) ? id : null;
}

/** Only store a video identifier and, if supplied, its starting time. */
export function youtubeLink(value: string): string | undefined {
  let address: URL;
  try {
    address = new URL(value);
  } catch {
    return;
  }
  if (!["https:", "http:"].includes(address.protocol)) return;
  const video = youtubeVideo(address);
  if (!video) return;
  const start = address.searchParams.get("t") || address.searchParams.get("start");
  return `https://www.youtube.com/watch?v=${video}${start ? `&t=${encodeURIComponent(start)}` : ""}`;
}
