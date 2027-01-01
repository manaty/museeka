/** Turns a series of points into the waves that make it up, in place. Real and imaginary parts are kept apart. */
export type Transform = (real: Float64Array, imaginary: Float64Array) => void;

/** For a power of two. */
function halving(points: number): Transform {
  const turns = Array.from({ length: points / 2 }, (_, index) => (-2 * Math.PI * index) / points);
  const [cosines, sines] = [Float64Array.from(turns, Math.cos), Float64Array.from(turns, Math.sin)];
  const bits = Math.log2(points);
  const mirror = Uint16Array.from({ length: points }, (_, index) => Number.parseInt(index.toString(2).padStart(bits, "0").split("").reverse().join(""), 2));
  return (real, imaginary) => {
    for (let index = 0; index < points; index++) {
      const other = mirror[index];
      if (other <= index) continue;
      const a = real[index];
      const b = imaginary[index];
      real[index] = real[other];
      imaginary[index] = imaginary[other];
      real[other] = a;
      imaginary[other] = b;
    }
    for (let half = 1; half < points; half *= 2) {
      const stride = points / (2 * half);
      for (let start = 0; start < points; start += 2 * half) {
        for (let index = 0; index < half; index++) {
          const low = start + index;
          const high = low + half;
          const cosine = cosines[index * stride];
          const sine = sines[index * stride];
          const a = real[high] * cosine - imaginary[high] * sine;
          const b = real[high] * sine + imaginary[high] * cosine;
          real[high] = real[low] - a;
          imaginary[high] = imaginary[low] - b;
          real[low] += a;
          imaginary[low] += b;
        }
      }
    }
  };
}

/** For a power of two, or three times one. */
export function fourier(points: number): Transform {
  if (points % 3) return halving(points);
  const third = points / 3;
  const inner = halving(third);
  const parts = [0, 1, 2].map(() => ({ real: new Float64Array(third), imaginary: new Float64Array(third) }));
  const turns = Array.from({ length: third }, (_, index) => (-2 * Math.PI * index) / points);
  const [cosines, sines, twiceCosines, twiceSines] = [turns.map(Math.cos), turns.map(Math.sin), turns.map((turn) => Math.cos(2 * turn)), turns.map((turn) => Math.sin(2 * turn))].map((each) => Float64Array.from(each));
  const slope = Math.sqrt(3) / 2;
  return (real, imaginary) => {
    for (let index = 0; index < third; index++) {
      for (let part = 0; part < 3; part++) {
        parts[part].real[index] = real[3 * index + part];
        parts[part].imaginary[index] = imaginary[3 * index + part];
      }
    }
    for (const part of parts) inner(part.real, part.imaginary);
    const [first, second, last] = parts;
    for (let index = 0; index < third; index++) {
      const a = second.real[index] * cosines[index] - second.imaginary[index] * sines[index];
      const b = second.real[index] * sines[index] + second.imaginary[index] * cosines[index];
      const c = last.real[index] * twiceCosines[index] - last.imaginary[index] * twiceSines[index];
      const d = last.real[index] * twiceSines[index] + last.imaginary[index] * twiceCosines[index];
      const middleReal = first.real[index] - (a + c) / 2;
      const middleImaginary = first.imaginary[index] - (b + d) / 2;
      const sideReal = slope * (b - d);
      const sideImaginary = slope * (c - a);
      real[index] = first.real[index] + a + c;
      imaginary[index] = first.imaginary[index] + b + d;
      real[index + third] = middleReal + sideReal;
      imaginary[index + third] = middleImaginary + sideImaginary;
      real[index + 2 * third] = middleReal - sideReal;
      imaginary[index + 2 * third] = middleImaginary - sideImaginary;
    }
  };
}
