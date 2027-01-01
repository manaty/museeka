const PITCH_CLASS_BY_LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function pitchClassOf(note: string): number | null {
  const match = /^([A-G])([#b]?)-?\d+$/.exec(note);
  if (!match) return null;
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return (PITCH_CLASS_BY_LETTER[match[1]] + accidental + 12) % 12;
}

/**
 * Hue (degrees) of a pitch class. Walks the circle of fifths rather than the
 * chromatic scale, so notes that sound close harmonically also look close: a
 * piece in C stays in one colour family and a modulation visibly shifts it.
 * C is gold; sharps run through coral and magenta to violet, flats through
 * green to teal, so the usual keys glow warm against the grass.
 */
export function pitchClassHue(pitchClass: number): number {
  return (85 - ((pitchClass * 7) % 12) * 30 + 360) % 360;
}

/** OKLCH → linear sRGB, so all twelve hues read as equally bright. */
export function oklchToLinear(lightness: number, chroma: number, hueDegrees: number): [number, number, number] {
  const hue = (hueDegrees * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  ];
}
