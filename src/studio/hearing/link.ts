import { youtubeLink } from "../../music/youtube";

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
  return youtubeLink(address.href) ?? address.href;
}
