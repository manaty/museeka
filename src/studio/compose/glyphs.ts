import type { Gesture } from "../../compose/advice";

/** One small drawing for each gesture, in a square of 24. */
export const GLYPHS: Record<Gesture, string> = {
  light: "M2 17h20M6 17a6 6 0 0 1 12 0M12 5v2.5M4.6 9.6l1.8 1.8M19.4 9.6l-1.8 1.8",
  journey: "M2 19c1.2-5 7-5 8.2 0ZM14 9c1-4.3 6.5-4.3 7.5 0ZM11.5 15.5l.6-.8M13.6 12.7l.6-.8",
  theme: "M17 5.5a2.5 2.5 0 1 0 .01 0M14.5 9.5 4 20M13.5 6.5 6 11",
  stars: "M4 17l5-9 6 5 5-8M4 17h.01M9 8h.01M15 13h.01M20 5h.01",
  wheel: "M12 3a9 9 0 1 0 .01 0M12 3l7.8 13.5H4.2Z",
  tide: "M2 9c2.5-3.5 4.2-3.5 6.7 0s4.2 3.5 6.7 0 4.2-3.5 6.6 0M2 16.5c2.5-3.5 4.2-3.5 6.7 0s4.2 3.5 6.7 0 4.2-3.5 6.6 0",
  loop: "M12 12C7.5 9 8 3 12 3s4.5 6 0 9c5.2-1.8 9 3.2 6.4 6.2S10 17 12 12c-.5 5.4-6.2 7.6-8.2 4.3S6.8 10.3 12 12"
};

/** A land seen whole. */
export const WHOLE = "M2 18.5c2-7 5.5-7 8 0M8 14.5c2-6 6.5-9 9.5-1s3 5 4.5 5M2 18.5h20M6.5 5.5a2 2 0 1 0 .01 0";
