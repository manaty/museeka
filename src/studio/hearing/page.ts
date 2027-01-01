import { AS_PLAYED } from "../../compose/ear/microphone";
import { words } from "./words";

/** Only the browsers that can silence a page while it is shared can share its sound: Chrome, Edge and their cousins, on a computer. */
export const hearsPages = () => Boolean(navigator.mediaDevices?.getDisplayMedia) && "suppressLocalAudioPlayback" in navigator.mediaDevices.getSupportedConstraints();

/** The small window in which the video will play, and how far it stays from the corner of this one. In pixels. */
const [WIDTH, HEIGHT, ASIDE] = [500, 400, 24];
/** What it hides of this one, on the right. What matters stays out of there. */
export const HIDDEN = WIDTH + ASIDE;
/** Hardly any other page is all in gold: the small window is easy to find, and to tell from another. */
const GOLD = [255, 217, 138];

/**
 * Opens a small window, which waits for the video. Once it is shared it can go to any page, and its sound follows:
 * the video only starts when someone listens. Nothing if the browser holds the window back. Must be called from a click.
 */
export function openSmallWindow(): Window | null {
  const [left, top] = [screenX + outerWidth - WIDTH - ASIDE, screenY + outerHeight - HEIGHT - ASIDE];
  const small = window.open("", "", `popup,width=${WIDTH},height=${HEIGHT},left=${left},top=${top}`);
  if (!small) return null;
  const { body, head } = small.document;
  small.document.title = words.video.windowName;
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon) head.append(Object.assign(small.document.createElement("link"), { rel: "icon", href: icon.href }));
  body.textContent = words.video.windowText;
  body.style.cssText = `display: grid; place-items: center; height: 100vh; margin: 0; background: rgb(${GOLD}); color: #2a1a08; font: 600 22px Inter, system-ui, sans-serif`;
  return small;
}

/** Points looked at in a picture, each way, and how far a colour may be from the one that is looked for: screens do not all show the same one. */
const POINTS = 8;
const NEAR = 48;
/** A browser that shows nothing for this long has nothing to tell. In milliseconds. */
const PATIENCE = 1500;

/** Whether a shared page is the small window. Without an answer, it is the one that was asked for. */
async function isSmallWindow(picture: MediaStreamTrack): Promise<boolean> {
  const look = async () => {
    const view = Object.assign(document.createElement("video"), { muted: true, srcObject: new MediaStream([picture]) });
    await view.play();
    const context = new OffscreenCanvas(POINTS, POINTS).getContext("2d")!;
    context.drawImage(view, 0, 0, POINTS, POINTS);
    const { data } = context.getImageData(0, 0, POINTS, POINTS);
    const golden = Array.from({ length: POINTS ** 2 }, (_, point) => GOLD.every((value, channel) => Math.abs(data[4 * point + channel] - value) < NEAR));
    return golden.filter(Boolean).length > POINTS ** 2 / 2;
  };
  return Promise.race([look().catch(() => true), new Promise<boolean>((resolve) => setTimeout(resolve, PATIENCE, true))]);
}

/** Asks which page to listen to, and tells whether it is the small window. Only its sound goes on. Must be called from a click. */
export async function sharePage(): Promise<{ stream: MediaStream; isSmall: boolean }> {
  const wishes = { video: { displaySurface: "browser" }, audio: AS_PLAYED, selfBrowserSurface: "exclude", surfaceSwitching: "exclude", monitorTypeSurfaces: "exclude" };
  const stream = await navigator.mediaDevices.getDisplayMedia(wishes);
  const [picture] = stream.getVideoTracks();
  const isSmall = await isSmallWindow(picture);
  picture.stop();
  return { stream, isSmall };
}
