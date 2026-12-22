import { loudnessOf, pitchOf, type Heard } from "./voice";

/** Some browsers have no microphone to offer, or keep it from pages that are not safe. */
export const canListen = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia);

/** Seconds between two moments listened to, on screens faster than the others. */
const EVERY = 0.013;

/**
 * Opens the microphone and tells what it hears, moment after moment. The sound is forgotten at once: it is
 * neither kept nor sent anywhere. Must be called from a click or a key. Returns what closes the microphone.
 */
export async function listenTo(onHeard: (heard: Heard) => void): Promise<() => void> {
  const context = new AudioContext();
  let stream: MediaStream | null = null;
  try {
    // The filters made for speech take a steady hum for a noise, and remove it.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await context.resume();
  } catch (error) {
    void context.close();
    throw error;
  }
  const tracks = stream.getTracks();
  const analyser = context.createAnalyser();
  analyser.fftSize = context.sampleRate > 60_000 ? 4096 : 2048;
  context.createMediaStreamSource(stream).connect(analyser);
  const sound = new Float32Array(analyser.fftSize);
  const delay = analyser.fftSize / 2 / context.sampleRate;
  let last = 0;
  let frame = requestAnimationFrame(function hear() {
    frame = requestAnimationFrame(hear);
    const time = context.currentTime - delay;
    if (time - last < EVERY) return;
    last = time;
    analyser.getFloatTimeDomainData(sound);
    onHeard({ time, midi: pitchOf(sound, context.sampleRate), loud: loudnessOf(sound) });
  });
  return () => {
    cancelAnimationFrame(frame);
    for (const track of tracks) track.stop();
    void context.close();
  };
}
