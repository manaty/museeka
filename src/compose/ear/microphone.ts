import { loudnessOf, pitchOf, type Heard } from "./voice";

/** Some browsers have no microphone to offer, or keep it from pages that are not safe. */
export const canListen = () => Boolean(globalThis.navigator?.mediaDevices?.getUserMedia);

/** The filters made for speech take a steady hum for a noise, and remove it. */
export const AS_PLAYED = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };

/** Asks for the microphone. Must be called from a click or a key. */
export const openMicrophone = () => navigator.mediaDevices.getUserMedia({ audio: AS_PLAYED });

/** Seconds between two moments listened to, on screens faster than the others. */
const EVERY = 0.013;

/**
 * Opens the microphone and tells what it hears, moment after moment. The sound is forgotten at once: it is
 * neither kept nor sent anywhere. Must be called from a click or a key. Returns what closes the microphone.
 */
export async function listenTo(onHeard: (heard: Heard) => void): Promise<() => void> {
  const context = new AudioContext();
  let stream: MediaStream | null = null;
  let frame = 0;
  const close = () => {
    cancelAnimationFrame(frame);
    for (const track of stream?.getTracks() ?? []) track.stop();
    void context.close();
  };
  try {
    stream = await openMicrophone();
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = context.sampleRate > 60_000 ? 4096 : 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const sound = new Float32Array(analyser.fftSize);
    const delay = analyser.fftSize / 2 / context.sampleRate;
    let last = 0;
    frame = requestAnimationFrame(function hear() {
      frame = requestAnimationFrame(hear);
      const time = context.currentTime - delay;
      if (time - last < EVERY) return;
      last = time;
      analyser.getFloatTimeDomainData(sound);
      onHeard({ time, midi: pitchOf(sound, context.sampleRate), loud: loudnessOf(sound) });
    });
    return close;
  } catch (error) {
    close(); // whatever went wrong, the microphone does not stay open
    throw error;
  }
}
