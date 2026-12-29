import * as THREE from "three";
import type { SoundObjectVisual, Vec3 } from "../core/types";
import { around, ball, between, block, boulder, gem, hull, limb, lots, part, sheet, turned, type PartOptions } from "./shapes";

/**
 * The objects that stand on the island. Each is made in two finenesses: `fine`
 * for the few near the camera, and a light one of the same size and colours for
 * all the others and for shadows. Figures look towards +z.
 */
export type Sculpture = (fine: boolean) => THREE.BufferGeometry[];

const { smoothstep } = THREE.MathUtils;
const SIDES = [-1, 1];

type Outline = Array<[number, number]>;
/** The same outline with about half the points. */
const rough = (outline: Outline) => outline.filter((_, index) => index % 2 === 0 || index === outline.length - 1);

/** Stone with moss wherever it is higher than `line`. */
function mossy(stone: string, line: number) {
  const grown = between(stone, "#6f9150");
  return (x: number, y: number, z: number) => grown(smoothstep(y + Math.sin(x * 9 + z * 7) * 0.12, line, line + 0.3) * 0.8);
}

// ─── Statue: a hooded singer whose face is the light ─────────────────────

const HOOD: Outline = [[0.37, 2], [0.29, 2.15], [0.3, 2.3], [0.33, 2.48], [0.3, 2.67], [0.19, 2.82], [0, 2.89]];
const HOOD_OPENING = 0.82;

const statue: Sculpture = (fine) => {
  const shape = (outline: Outline) => (fine ? outline : rough(outline));
  const hood = (outline: Outline) =>
    new THREE.LatheGeometry(shape(outline).map(([radius, y]) => new THREE.Vector2(radius, y)), fine ? 14 : 6, HOOD_OPENING, 2 * (Math.PI - HOOD_OPENING));
  const rim = (side: number) => HOOD.map(([radius, y]): Vec3 => [Math.sin(side * HOOD_OPENING) * radius, y, Math.cos(HOOD_OPENING) * radius]);
  const sunlit = between("#a99f84", "#e0d7bd");
  const cloth: PartOptions = { color: (_, y) => sunlit(smoothstep(y, 0.55, 1.9)), grain: 0.035 };
  const sash: PartOptions = { color: "#c9b98e", tint: 0.8, grain: 0.06 };
  return [
    part(turned(shape([[0.98, 0], [1, 0.07], [0.97, 0.2], [0.84, 0.27], [0.8, 0.3], [0.8, 0.46], [0.73, 0.53], [0, 0.53]]), 8), { color: "#a39a82", grain: 0.08, footing: 0.35 }),
    part(
      turned(shape([[0.6, 0.5], [0.64, 0.57], [0.6, 0.74], [0.52, 1], [0.43, 1.3], [0.36, 1.58], [0.34, 1.7], [0.38, 1.86], [0.39, 1.98], [0.3, 2.1], [0.16, 2.2]]), fine ? 28 : 8, fine ? 14 : 0, (y) => 0.1 * smoothstep(1.65 - y, 0, 1)),
      cloth
    ),
    part(turned(shape([[0.5, 1.72], [0.49, 1.78], [0.45, 1.92], [0.36, 2.05], [0.2, 2.18]]), fine ? 20 : 8, fine ? 10 : 0, (y) => 0.05 * smoothstep(2.05 - y, 0, 0.3)), { color: "#efe7cf", grain: 0.04 }),
    ...SIDES.flatMap((side) => [
      part(sheet(fine ? 4 : 1, 1, (along, across) => [side * (0.07 + along * 0.05) + across * (0.05 + along * 0.02), 1.62 - along * 0.78, 0.385 + along * 0.17]), sash),
      part(
        limb([[side * 0.3, 1.99, 0.02], [side * 0.52, 1.8, 0.08], [side * 0.5, 1.56, 0.25], [side * 0.22, 1.56, 0.43]], (along) => (along < 0.9 ? 0.1 + 0.06 * along : 0.055), fine ? 8 : 3, fine ? 8 : 4),
        { color: "#d5cbb0", grain: 0.04 }
      )
    ]),
    part(ball(0.15, fine ? 1 : 0), { at: [0, 1.7, 0.48], color: "#fff6dd", tint: 0.45, glow: 1 }),
    // The light shows through the cloth, so a statue that has sung can be told from behind too.
    part(hood(HOOD), { ...cloth, glow: (_, y) => 0.5 * smoothstep(y, 2, 2.4) }),
    part(hood([...HOOD].reverse().map(([radius, y]) => [radius * 0.9, y - 0.03])), { color: "#8f866f" }),
    part(ball(0.215, fine ? 2 : 1), { at: [0, 2.46, 0.06], scale: [0.9, 1.12, 0.9], color: "#f3ead0", tint: 0.3, glow: 0.9 }),
    part(new THREE.TorusGeometry(0.5, 0.028, fine ? 4 : 3, fine ? 36 : 14), { at: [0, 2.52, -0.2], color: "#e9d9a6", glow: 1 }),
    ...(fine
      ? [
          part(turned([[0.35, 1.58], [0.385, 1.61], [0.385, 1.69], [0.35, 1.72]], 14), sash),
          part(limb([...rim(-1), ...rim(1).reverse().slice(1)], () => 0.032, 26, 5), { color: "#e9d9a6", tint: 0.5, glow: 0.5 }),
          ...SIDES.map((side) => part(ball(0.075), { at: [side * 0.15, 1.57, 0.47], scale: [1, 0.7, 1.15], color: "#efe4c8" })),
          ...around(8, (angle) => {
            const facing = angle + Math.PI / 8;
            return part(gem(0.075), { at: [Math.sin(facing) * 0.74, 0.385, Math.cos(facing) * 0.74], scale: [0.75, 1, 0.4], rotate: [0, facing, 0], color: "#f3ead0", tint: 0.4, glow: 1 });
          }),
          ...around(16, (angle, index) => {
            const length = index % 2 ? 0.05 : 0.11;
            return part(gem(1), { at: [Math.sin(angle) * (0.55 + length), 2.52 + Math.cos(angle) * (0.55 + length), -0.2], scale: [0.02, length, 0.02], rotate: [0, 0, -angle], color: "#e9d9a6", glow: 1 });
          })
        ]
      : [])
  ];
};

// ─── Arch: cut stones, with a line of light along the opening ────────────

const arch: Sculpture = (fine) => {
  const random = lots(5);
  const [inner, outer, spring] = [0.62, 1.12, 2.1];
  const STONES = ["#a2977c", "#b3a98d", "#978c74", "#bdb397"];
  const stone = (): PartOptions => ({ color: STONES[Math.floor(random() * STONES.length)], grain: 0.05, footing: 0.3 });
  const edge = fine ? 0.045 : 0;
  const bow = (turn: number, radius: number, z: number): Vec3 => [Math.cos(turn) * radius, spring + Math.sin(turn) * radius, z];
  const wedges = fine ? 9 : 5;
  const joint = fine ? 0.05 : 0;
  const light: PartOptions = { color: "#f6ecd0", tint: 0.3, glow: 1 };
  const leaf = (size: number) =>
    sheet(2, 2, (along, across) => [across * Math.sin(along * Math.PI) * size * 0.42, along * size, 0.03 + (1 - Math.abs(across)) * Math.sin(along * Math.PI) * size * 0.16]);
  return [
    ...SIDES.flatMap((side) => [
      part(block(0.88, 0.3, 0.94, edge), { at: [side * 0.96, 0.15, 0], ...stone() }),
      ...(fine
        ? [0, 1, 2, 3].map((level) =>
            part(block(0.67 - level * 0.015, 0.42, 0.66 - level * 0.02, edge), {
              at: [side * 0.97 + (random() - 0.5) * 0.03, 0.52 + level * 0.43, (random() - 0.5) * 0.03],
              rotate: [0, (random() - 0.5) * 0.09, 0],
              ...stone()
            })
          )
        : [part(block(0.62, 1.74, 0.6), { at: [side * 0.97, 1.17, 0], ...stone() })]),
      part(block(0.8, 0.13, 0.78, edge), { at: [side * 0.97, 2.09, 0], ...stone() }),
      // Signs carved on both faces.
      ...(fine ? SIDES.flatMap((face) => [0.96, 1.38].map((y) => part(gem(0.1), { at: [side * 0.97, y, face * 0.31], scale: [0.62, 1.4, 0.4], ...light }))) : [])
    ]),
    ...Array.from({ length: wedges }, (_, index) => {
      const key = index === (wedges - 1) / 2;
      const [from, to] = [index + joint, index + 1 - joint].map((step) => (step / wedges) * Math.PI);
      const [near, far, deep] = [inner - (key ? 0.05 : 0), outer + (key ? 0.1 : 0.02 * random()), key ? 0.36 : 0.3 + random() * 0.02];
      const face = (z: number) =>
        [from, to].flatMap((turn) => (fine ? [bow(turn, near, z - 0.04 * Math.sign(z)), bow(turn, far, z - 0.04 * Math.sign(z)), bow(turn, near + 0.04, z), bow(turn, far - 0.04, z)] : [bow(turn, near, z), bow(turn, far, z)]));
      return part(hull([...face(deep), ...face(-deep)]), stone());
    }),
    ...SIDES.map((face) => part(gem(0.16), { at: [0, 2.96, face * 0.36], scale: [0.85, 1.25, 0.5], ...light })),
    part(
      limb([[-inner, 0.34, 0], [-inner, 1, 0], [-inner, 1.6, 0], ...Array.from({ length: 9 }, (_, index) => bow(Math.PI - (index / 8) * Math.PI, inner, 0)), [inner, 1.6, 0], [inner, 1, 0], [inner, 0.34, 0]], () => 0.04, fine ? 40 : 12, fine ? 4 : 3),
      { color: "#e8dcc0", glow: 1 }
    ),
    // Fallen chips, and ivy climbing one side.
    ...(fine
      ? [
          ...SIDES.map((side) => part(boulder(side + 20, [0.2, 0.13, 0.17], 10), { at: [side * 1.42, 0.06, 0.36], ...stone() })),
          part(limb([[1.2, 0.02, 0.38], [1.02, 0.6, 0.36], [1.2, 1.1, 0.34], [0.95, 1.7, 0.35], [1.1, 2.2, 0.4]], () => 0.018, 12, 3), { color: "#4f6b3c" }),
          ...Array.from({ length: 16 }, (_, index) =>
            part(leaf(0.16 + random() * 0.1), { at: [1.1 + (random() - 0.5) * 0.28, 0.12 + index * 0.135, 0.335], rotate: [-0.35, 0, (random() - 0.5) * 2.6], color: index % 3 ? "#5f8f4a" : "#7dab58", grain: 0.12 })
          )
        ]
      : [])
  ];
};

// ─── Crystal: prisms grown out of a rock ─────────────────────────────────

/** Six sides and an off-centre point, like quartz. */
function prism(seed: number, radius: number, height: number, fine: boolean) {
  const random = lots(seed);
  const tip: Vec3 = [(random() - 0.5) * radius, height, (random() - 0.5) * radius];
  const ring = (size: number, y: number) =>
    around(fine ? 6 : 5, (angle): Vec3 => {
      const out = radius * size * (0.88 + random() * 0.2);
      return [Math.cos(angle) * out, y * height + (random() - 0.5) * radius * 0.5, Math.sin(angle) * out];
    });
  return hull([tip, ...ring(0.9, 0.7), ...(fine ? ring(1, 0.2) : []), ...ring(0.78, 0)]);
}

const crystal: Sculpture = (fine) => {
  const random = lots(11);
  // Brightest at the heart, where they all meet.
  const light = (x: number, y: number, z: number) => 0.95 - 0.4 * smoothstep(Math.hypot(x, y - 0.35, z), 0.2, 1.9);
  const group = (count: number, start: number, reach: number, size: [number, number], tilt: [number, number]) =>
    around(count, (turn, index) => {
      const angle = start + turn + (random() - 0.5) * 0.5;
      const height = size[0] + random() * (size[1] - size[0]);
      const lean = tilt[0] + random() * (tilt[1] - tilt[0]);
      return part(prism(index + count * 10, height * 0.145 + 0.035, height, fine), {
        at: [Math.cos(angle) * reach, -0.02, Math.sin(angle) * reach],
        rotate: [Math.sin(angle) * lean, angle, -Math.cos(angle) * lean],
        tint: 0.62 + random() * 0.24,
        glow: light,
        grain: 0.13
      });
    });
  return [
    part(prism(1, 0.31, 2.25, fine), { at: [0, -0.02, 0], rotate: [0.04, 0.4, 0.05], tint: 0.82, glow: light, grain: 0.13 }),
    ...group(5, 0.3, 0.3, [1, 1.5], [0.22, 0.42]),
    ...(fine ? group(7, 0.7, 0.5, [0.4, 0.75], [0.5, 0.85]) : []),
    ...around(6, (angle, index) =>
      part(boulder(index + 40, [0.36, 0.2, 0.28], fine ? 12 : 8), { at: [Math.cos(angle) * 0.52, 0.04, Math.sin(angle) * 0.52], rotate: [0, angle, 0], color: index % 2 ? "#5f6468" : "#737a7d", grain: 0.1, footing: 0.2 })
    )
  ];
};

// ─── Flower ──────────────────────────────────────────────────────────────

const flower: Sculpture = (fine) => {
  const petals = (count: number, start: number, length: number, width: number, rise: number, curl: number) =>
    around(count, (turn) =>
      part(
        sheet(fine ? 5 : 2, fine ? 2 : 1, (along, across) => {
          const half = width * Math.sin(Math.PI * Math.min(1, 0.1 + along * 0.9)) * (0.72 + along * 0.5);
          const cup = fine ? (1 - Math.abs(across)) * -0.22 * half : 0;
          return [0.05 + along * length, Math.sin(along * 1.9) * rise - along ** 3 * curl + cup, across * half];
        }),
        { at: [0, 1.1, 0], rotate: [0, start + turn, 0], color: "#fff1cf", tint: (x, _, z) => 0.5 + 0.48 * smoothstep(Math.hypot(x, z), 0.1, 0.34), glow: 0.35, grain: 0.05 }
      )
    );
  const leafy = between("#2f7347", "#5fae5d");
  const green: PartOptions = { color: (_, y) => leafy(smoothstep(y, 0, 1)), grain: 0.07 };
  return [
    part(limb([[0, -0.02, 0], [0.05, 0.36, 0.02], [-0.03, 0.76, 0], [0, 1.12, 0]], (along) => 0.05 - along * 0.018, fine ? 8 : 3, fine ? 6 : 3), green),
    ...around(3, (turn, index) =>
      part(
        sheet(fine ? 5 : 2, fine ? 2 : 1, (along, across) => {
          const half = 0.1 * Math.sin(Math.PI * (0.08 + along * 0.92));
          return [0.02 + along * 0.5, 0.06 + Math.sin(along * 2.1) * (0.36 - index * 0.06) + Math.abs(across) * half * 0.5, across * half];
        }),
        { rotate: [0, 0.6 + turn, 0], ...green }
      )
    ),
    ...petals(8, 0, 0.42, 0.135, 0.13, 0.1),
    ...petals(6, 0.3, 0.27, 0.105, 0.2, 0.02),
    part(ball(0.085, fine ? 1 : 0), { at: [0, 1.17, 0], scale: [1, 0.7, 1], color: "#ffd45e", glow: 0.6, grain: 0.1 }),
    ...(fine
      ? [
          // A bud still closed, on a stem of its own.
          part(limb([[0.03, 0.42, 0.02], [0.14, 0.62, 0.1], [0.2, 0.84, 0.13]], () => 0.02, 5, 4), green),
          part(ball(0.075), { at: [0.2, 0.92, 0.13], scale: [0.85, 1.5, 0.85], color: "#fff1cf", tint: 0.8, glow: 0.35 }),
          part(turned([[0.02, 1], [0.1, 1.06], [0.085, 1.12], [0, 1.13]], 8), green),
          ...around(9, (angle) => {
            const [x, z] = [Math.cos(angle), Math.sin(angle)];
            return [
              part(limb([[x * 0.04, 1.18, z * 0.04], [x * 0.1, 1.27, z * 0.1]], () => 0.008, 1, 3), { color: "#ffe28a", glow: 0.4 }),
              part(gem(0.026), { at: [x * 0.1, 1.27, z * 0.1], color: "#fff0b8", glow: 1 })
            ];
          }).flat()
        ]
      : [])
  ];
};

// ─── Bird: hovering, wings raised ────────────────────────────────────────

const bird: Sculpture = (fine) => {
  const feather = (length: number, width: number) =>
    sheet(fine ? 3 : 2, fine ? 2 : 1, (along, across) => {
      const half = width * Math.sin(Math.PI * (0.14 + along * 0.86)) ** 0.7;
      return [across * half, along * length, (1 - Math.abs(across)) * width * 0.35 - along ** 2 * length * 0.12];
    });
  /** Feathers side by side, from one direction to another; fewer and wider ones in the light version. */
  const fan = (feathers: number, root: Vec3, from: Vec3, to: Vec3, normal: Vec3, length: (share: number) => number, width: number, options: PartOptions) => {
    const count = fine ? feathers : 3;
    const lift = new THREE.Vector3(...normal).normalize();
    return Array.from({ length: count }, (_, index) => {
      const share = index / (count - 1);
      const along = new THREE.Vector3(...from).lerp(new THREE.Vector3(...to), share);
      along.addScaledVector(lift, -along.dot(lift)).normalize();
      const across = new THREE.Vector3().crossVectors(along, lift);
      const place = new THREE.Matrix4().makeBasis(across, along, lift).setPosition(new THREE.Vector3(...root).addScaledVector(lift, index * 0.006));
      return part(feather(length(share), (width * feathers) / count).applyMatrix4(place), options);
    });
  };
  const plumage: PartOptions = { color: "#fff3d8", tint: 0.82, glow: 0.35, grain: 0.06 };
  const tips: PartOptions = { color: "#2b2440", tint: 0.62, glow: 0.35, grain: 0.06 };
  const body: Outline = [[0.02, -0.5], [0.1, -0.4], [0.19, -0.2], [0.235, 0], [0.215, 0.15], [0.16, 0.26], [0.165, 0.35], [0.15, 0.45], [0.08, 0.52], [0, 0.54]];
  const forward = Math.PI / 2 - 0.32;
  return [
    part(turned(fine ? body : rough(body), fine ? 12 : 6), { at: [0, 0.72, 0], rotate: [forward, 0, 0], color: "#fff3d8", tint: (_, y, z) => (y < 0.69 + z * 0.34 ? 0.25 : 1), glow: 0.4, grain: 0.04 }),
    part(turned([[0.055, 0], [0.045, 0.05], [0, 0.17]], fine ? 5 : 3), { at: [0, 0.876, 0.48], rotate: [forward + 0.12, 0, 0], color: "#f6b94a" }),
    ...SIDES.flatMap((side) => [
      ...fan(7, [side * 0.3, 0.97, 0.04], [side * 0.9, 0.62, 0.05], [side * 0.42, 0.1, -1], [side * -0.5, 0.86, 0.1], (share) => 0.66 - share * 0.22, 0.085, tips),
      ...(fine
        ? [
            ...fan(5, [side * 0.2, 0.93, 0.07], [side * 0.9, 0.62, 0], [side * 0.4, 0.1, -1], [side * -0.5, 0.86, 0.1], (share) => 0.44 - share * 0.12, 0.085, plumage),
            part(limb([[side * 0.12, 0.84, 0.12], [side * 0.36, 1, 0.1], [side * 0.56, 1.13, 0.02]], (along) => 0.07 - along * 0.045, 4, 5), plumage),
            part(ball(0.032, 0), { at: [side * 0.128, 0.905, 0.385], color: "#1c1a2c" })
          ]
        : [])
    ]),
    ...fan(5, [0, 0.62, -0.36], [-0.45, -0.1, -1], [0.45, -0.1, -1], [0, 1, -0.15], (share) => 0.44 - Math.abs(share - 0.5) * 0.16, 0.065, tips),
    ...(fine ? fan(3, [0, 0.97, 0.33], [0, 1, -0.35], [0, 0.5, -1], [1, 0, 0], () => 0.17, 0.035, tips) : [])
  ];
};

// ─── Tree, with lanterns for fruit ───────────────────────────────────────

const CROWN: Array<[Vec3, number]> = [
  [[-0.82, 2.72, 0.12], 0.7], [[0.78, 2.86, 0.3], 0.76], [[0.12, 2.72, -0.78], 0.68], [[0.02, 3.3, 0.35], 0.82],
  [[-0.5, 3.52, -0.32], 0.64], [[0.56, 3.62, -0.28], 0.62], [[0, 4.02, 0.02], 0.56]
];

const tree: Sculpture = (fine) => {
  const random = lots(3);
  const bark: PartOptions = { color: "#75513b", grain: 0.12, footing: 0.3 };
  /** A ball of leaves pushed about, without opening its seams. */
  const clump = (size: number, detail: number) => {
    const crown = ball(size, detail);
    const { array } = crown.attributes.position;
    for (let index = 0; index < array.length; index += 3) {
      const [x, y, z] = [array[index], array[index + 1], array[index + 2]].map((value) => value / size);
      const swell = 1 + 0.13 * Math.sin(x * 7 + y * 4) * Math.cos(z * 6 - y * 3);
      for (let axis = 0; axis < 3; axis += 1) array[index + axis] *= swell;
    }
    return crown;
  };
  const [low, high] = [between("#2d6b46", "#8fce62"), between("#8fce62", "#c4e07c")];
  const leaves: PartOptions = { color: (_, y) => (y < 3.3 ? low(smoothstep(y, 2.1, 3.3)) : high(smoothstep(y, 3.3, 4.4))), tint: 0.74, grain: 0.13 };
  return [
    part(limb([[0, -0.1, 0], [0.06, 0.7, 0.04], [-0.07, 1.5, 0], [0.02, 2.5, 0.02]], (along) => 0.3 - along * 0.17 + 0.16 * (1 - along) ** 5, fine ? 9 : 4, fine ? 9 : 5), bark),
    ...CROWN.slice(0, fine ? 5 : 3).map(([[x, y, z]], index) => part(limb([[0, 1.5 + index * 0.12, 0], [x * 0.5, 2.05 + index * 0.1, z * 0.5], [x * 0.9, y, z * 0.9]], (along) => 0.11 - along * 0.06, fine ? 5 : 2, fine ? 5 : 3), bark)),
    ...CROWN.flatMap(([[x, y, z], size], index) => [
      part(clump(size, fine || index < 4 ? 1 : 0), { at: [x, y, z], rotate: [0, index, 0], scale: [1, 0.82, 1], ...leaves }),
      // Smaller ones all around break the outline.
      ...(fine
        ? Array.from({ length: 6 }, (_, n) => {
            const up = 0.85 - n * 0.26;
            const angle = n * 2.4 + index * 1.3;
            const out = Math.sqrt(1 - up * up) * size * 0.84;
            return part(clump(size * (0.34 + random() * 0.18), 0), { at: [x + Math.cos(angle) * out, y + up * size * 0.7, z + Math.sin(angle) * out], rotate: [0, random() * 6, 0], scale: [1, 0.8, 1], ...leaves });
          })
        : [])
    ]),
    ...(fine
      ? [
          ...around(5, (angle) => {
            const [x, z] = [Math.cos(angle + 0.4), Math.sin(angle + 0.4)];
            return part(limb([[x * 0.18, 0.4, z * 0.18], [x * 0.46, 0.13, z * 0.46], [x * 0.82, -0.08, z * 0.82]], (along) => 0.14 - along * 0.11, 4, 5), bark);
          }),
          ...around(8, (turn, index) => {
            const reach = 0.62 + (index % 3) * 0.26;
            const y = 2.06 + (index % 2) * 0.16 + (index % 3) * 0.05;
            const [x, z] = [Math.cos(turn + 0.5) * reach, Math.sin(turn + 0.5) * reach];
            return [
              part(limb([[x, y + 0.6, z], [x, y + 0.08, z]], () => 0.01, 1, 3), { color: "#4d3a2c" }),
              part(ball(0.1, 0), { at: [x, y, z], scale: [0.85, 1.15, 0.85], color: "#ffe9b0", tint: 0.3, glow: 1 })
            ];
          }).flat()
        ]
      : [])
  ];
};

// ─── Rock: split open, with crystals inside ──────────────────────────────

const rock: Sculpture = (fine) => {
  const turn = 0.35;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const half = (side: number) => {
    const { array } = boulder(31, [1.05, 0.78, 0.82], fine ? 30 : 16).attributes.position;
    const corners: Vec3[] = [];
    for (let index = 0; index < array.length; index += 3) {
      const x = (array[index] - 0.1) * side;
      if (x > -0.25) corners.push([side * Math.max(0, x), array[index + 1], array[index + 2]]);
    }
    return hull(corners);
  };
  return [
    ...SIDES.map((side) =>
      part(half(side), { at: [side * 0.13 - 0.12, 0.4, 0.05], rotate: [0, turn, side * -0.16], color: mossy(side < 0 ? "#7b7a75" : "#858178", 0.62), grain: 0.09, footing: 0.3 })
    ),
    // Along the split, tallest in the middle.
    ...Array.from({ length: fine ? 9 : 4 }, (_, index) => {
      const along = fine ? index / 4 - 1 : index / 1.5 - 1;
      const z = along * 0.56;
      const aside = fine ? (index % 2 ? 0.05 : -0.05) : 0;
      return part(prism(index + 70, fine ? 0.1 : 0.13, 1.22 - along * along * 0.62 - (index % 2) * 0.12, false), {
        at: [-0.12 + aside * cos + z * sin, 0.04, 0.05 - aside * sin + z * cos],
        rotate: [along * 0.34, index, aside * -3],
        color: "#d8cfb8",
        tint: 0.4,
        glow: 1,
        grain: 0.12
      });
    }),
    part(boulder(32, [0.58, 0.4, 0.5], fine ? 18 : 9), { at: [1.02, 0.22, -0.2], rotate: [0.2, 0.1, 0.12], color: mossy("#938f86", 0.45), grain: 0.09, footing: 0.3 }),
    part(boulder(33, [0.42, 0.3, 0.36], fine ? 16 : 8), { at: [-1.06, 0.16, -0.34], rotate: [0.25, 0.5, 0.1], color: "#6b6866", grain: 0.09, footing: 0.3 }),
    ...(fine
      ? [[0.66, 0.74], [-0.72, 0.72], [1.36, 0.28], [0.1, 0.98], [-1.3, 0.12]].map(([x, z], index) =>
          part(boulder(index + 50, [0.15 + (index % 3) * 0.03, 0.1, 0.14], 10), { at: [x, 0.04, z], color: index % 2 ? "#938f86" : "#75726d", grain: 0.08 })
        )
      : [])
  ];
};

// ─── Crab ────────────────────────────────────────────────────────────────

const crab: Sculpture = (fine) => {
  const shell: PartOptions = { tint: 1, glow: 0.4, grain: 0.05 };
  const back: Outline = [[0, 0.12], [0.32, 0.13], [0.5, 0.23], [0.57, 0.34], [0.53, 0.44], [0.4, 0.56], [0.2, 0.64], [0, 0.66]];
  const SPOTS = [[0, 0.63, -0.04, 0.1], [0.3, 0.55, 0.05, 0.08], [-0.3, 0.55, 0.05, 0.08], [0.2, 0.56, -0.26, 0.07], [-0.2, 0.56, -0.26, 0.07], [0.47, 0.45, -0.12, 0.06], [-0.47, 0.45, -0.12, 0.06]];
  return [
    part(turned(fine ? back : rough(back), fine ? 14 : 8), { ...shell, scale: [1.22, 1, 0.92], color: "#ffe8cd", tint: (_, y) => (y < 0.29 ? 0.25 : 1) }),
    ...SPOTS.slice(0, fine ? 7 : 1).map(([x, y, z, size]) => part(ball(size, fine ? 1 : 0), { at: [x, y, z], scale: [1, 0.5, 1], color: "#ffffff", tint: 0.62, glow: 0.8 })),
    ...SIDES.flatMap((side) => [
      part(ball(0.1, fine ? 1 : 0), { at: [side * 0.2, 0.84, 0.47], color: "#fff8ea", glow: 0.3 }),
      part(limb([[side * 0.17, 0.5, 0.36], [side * 0.2, 0.66, 0.44], [side * 0.2, 0.78, 0.46]], () => 0.035, fine ? 3 : 1, fine ? 6 : 3), shell),
      // Claws held up in front, each with a thick finger and a thin one.
      part(limb([[side * 0.54, 0.34, 0.28], [side * 0.88, 0.34, 0.42], [side * 0.9, 0.56, 0.6]], (along) => 0.08 + along * 0.02, fine ? 5 : 2, fine ? 7 : 4), shell),
      part(ball(0.2, fine ? 1 : 0), { at: [side * 0.88, 0.68, 0.68], scale: [0.78, 1, 1.05], ...shell }),
      part(limb([[side * 0.88, 0.72, 0.62], [side * 0.9, 0.98, 0.7], [side * 0.84, 1.1, 0.92], [side * 0.78, 1, 1.1]], (along) => 0.135 * Math.sqrt(1 - along * 0.97), fine ? 7 : 3, fine ? 7 : 4), shell),
      part(limb([[side * 0.86, 0.6, 0.74], [side * 0.82, 0.66, 0.94], [side * 0.78, 0.84, 1.08]], (along) => 0.085 * (1 - along * 0.9), fine ? 5 : 2, fine ? 6 : 3), { ...shell, color: "#ffe8cd", tint: 0.7 }),
      ...[0, 1, 2, 3].map((index) => {
        const z = 0.16 - index * 0.2;
        return part(limb([[side * 0.5, 0.3, z], [side * 0.86, 0.5, z * 1.35], [side * 1.06, 0.3, z * 1.6], [side * 1.2, -0.04, z * 1.75]], (along) => 0.07 - along * 0.055, fine ? 7 : 3, fine ? 5 : 3), shell);
      }),
      ...(fine
        ? [
            part(ball(0.052), { at: [side * 0.185, 0.85, 0.538], color: "#1c1a2c" }),
            part(ball(0.016, 0), { at: [side * 0.2, 0.878, 0.583], color: "#ffffff", glow: 0.5 })
          ]
        : [part(ball(0.06, 0), { at: [side * 0.185, 0.85, 0.538], color: "#1c1a2c" })])
    ]),
    ...(fine ? [part(limb([[-0.13, 0.31, 0.5], [0, 0.27, 0.535], [0.13, 0.31, 0.5]], () => 0.014, 6, 4), { color: "#3a1f2b" })] : [])
  ];
};

// ─── Temple ──────────────────────────────────────────────────────────────

const temple: Sculpture = (fine) => {
  const edge = fine ? 0.05 : 0;
  const column: Outline = [[0.27, 0.8], [0.27, 0.9], [0.2, 0.96], [0.2, 1.4], [0.185, 2.1], [0.165, 2.6], [0.24, 2.7], [0.27, 2.76], [0.27, 2.86]];
  const marble = between("#d9cda6", "#f1e7c4");
  const tiles = fine ? 6 : 1;
  return [
    part(block(4.6, 0.3, 3.8, edge), { at: [0, 0.1, 0], color: "#8f866c", footing: 0.25, grain: 0.04 }),
    part(block(4.05, 0.32, 3.25, edge), { at: [0, 0.41, 0], color: "#b3a883", grain: 0.04 }),
    part(block(3.5, 0.26, 2.7, edge), { at: [0, 0.69, 0], color: "#d1c395", grain: 0.04 }),
    ...[-1.42, -0.56, 0.56, 1.42].flatMap((x) =>
      [-1.04, 1.04].map((z) => part(turned(fine ? column : rough(column), fine ? 20 : 5, fine ? 10 : 0, (y) => (y > 0.95 && y < 2.65 ? 0.07 : 0)), { at: [x, 0, z], color: (_, y) => marble(smoothstep(y, 0.8, 2.6)), grain: 0.02 }))
    ),
    part(turned([[0.42, 0.82], [0.42, 0.9], [0.26, 0.98], [0.2, 1.2], [0.24, 1.36], [0.44, 1.5], [0.5, 1.62], [0.45, 1.64], [0, 1.55]], fine ? 12 : 6), { color: "#b8ab82", grain: 0.05 }),
    part(ball(0.4, fine ? 2 : 1), { at: [0, 1.86, 0], scale: [1, 1.08, 1], color: "#ffe9b0", glow: 1 }),
    part(block(3.72, 0.2, 2.92, edge), { at: [0, 2.95, 0], color: "#cabd93", grain: 0.04 }),
    part(block(4.02, 0.14, 3.22, edge), { at: [0, 3.22, 0], color: "#c3b68c", grain: 0.04 }),
    // Rows of tiles, each resting on the one below.
    ...Array.from({ length: tiles }, (_, row) => {
      const [low, high] = [1 - row / tiles, 1 - (row + 1.12) / tiles];
      return part(new THREE.CylinderGeometry(Math.max(0.02, 2.72 * high), 2.72 * low + 0.06, 1.06 / tiles, 4, 1), {
        at: [0, 3.36 + (row + 0.5) * (1.06 / tiles), 0],
        rotate: [0, Math.PI / 4, 0],
        scale: [1, 1, 0.82],
        color: row % 2 ? "#a4604a" : "#b0684f",
        grain: 0.05
      });
    }),
    part(ball(0.13, fine ? 1 : 0), { at: [0, 4.5, 0], color: "#ffe9b0", glow: 1 }),
    ...(fine
      ? [
          part(new THREE.TorusGeometry(0.86, 0.035, 4, 32), { at: [0, 0.83, 0], rotate: [Math.PI / 2, 0, 0], color: "#ffe9b0", glow: 0.9 }),
          ...SIDES.flatMap((side) => [
            ...Array.from({ length: 13 }, (_, index) => part(block(0.14, 0.12, 0.1), { at: [-1.68 + index * 0.28, 3.1, side * 1.44], color: "#e4d9b2" })),
            ...Array.from({ length: 9 }, (_, index) => part(block(0.1, 0.12, 0.14), { at: [side * 1.84, 3.1, -1.12 + index * 0.28], color: "#e4d9b2" }))
          ])
        ]
      : [])
  ];
};

// ─── Spring: boulders around a lit pool. Symmetric, so it sits on any slope ─

const waterfall: Sculpture = (fine) => {
  const random = lots(17);
  const water: PartOptions = { color: "#dffaff", glow: 0.45, grain: 0.04 };
  const foam: PartOptions = { color: "#f2feff", glow: 0.5 };
  const pool: Outline = [[1.85, 0], [1.85, 0.4], [1.5, 0.43], [1.2, 0.4], [0.9, 0.44], [0.55, 0.4], [0, 0.42]];
  return [
    ...around(11, (angle, index) => {
      const size = 0.62 + random() * 0.34;
      return part(boulder(index + 60, [size * 1.12, size, size], fine ? 18 : 9), { at: [Math.cos(angle) * 2.02, 0.1, Math.sin(angle) * 2.02], rotate: [0, -angle, 0], color: mossy(index % 2 ? "#6f7675" : "#858a86", 0.5), grain: 0.09, footing: 0.2 });
    }),
    part(turned(fine ? pool : rough(pool), fine ? 24 : 10), { color: "#9fe6f2", tint: 0.3, glow: 0.3, grain: 0.05 }),
    ...[[0.62, 0.5, 0.35], [0.46, 0.4, 0.82], [0.3, 0.3, 1.18]].map(([wide, tall, y], index) => part(boulder(index + 80, [wide, tall, wide], fine ? 16 : 8), { at: [0, y, 0], rotate: [0, index, 0], color: "#7b8280", grain: 0.1 })),
    ...around(5, (angle) => {
      const [x, z] = [Math.cos(angle + 0.3), Math.sin(angle + 0.3)];
      return [
        part(limb([[0, 1.36, 0], [x * 0.3, 1.66, z * 0.3], [x * 0.72, 1.3, z * 0.72], [x * 0.98, 0.42, z * 0.98]], (along) => 0.055 + along * 0.05, fine ? 9 : 4, fine ? 6 : 3), water),
        part(fine ? ball(0.2, 0) : gem(0.2), { at: [x, 0.44, z], scale: [1.2, 0.5, 1.2], ...foam })
      ];
    }).flat(),
    part(ball(0.17, fine ? 1 : 0), { at: [0, 1.5, 0], scale: [1.2, 0.8, 1.2], ...foam }),
    ...(fine
      ? around(4, (angle, index) => {
          const at: Vec3 = [Math.cos(angle + 0.9) * 1.42, 0.45, Math.sin(angle + 0.9) * 1.42];
          const pad = part(new THREE.CylinderGeometry(0.2, 0.17, 0.03, 9, 1, false, 0.3, 5.6), { at, rotate: [0, index * 2, 0], color: "#5f9a52", grain: 0.08 });
          const petal = () => sheet(2, 1, (along, across) => [along * 0.13, along * 0.1, across * 0.05 * Math.sin(Math.PI * (0.2 + along * 0.8))]);
          return index % 2 ? [pad, ...around(6, (turn) => part(petal(), { at: [at[0], at[1] + 0.02, at[2]], rotate: [0, turn, 0], color: "#ffd9ec", glow: 0.3 }))] : [pad];
        }).flat()
      : [])
  ];
};

// ─── Bellflower: glass bells on a bowed stem ─────────────────────────────

const bellflower: Sculpture = (fine) => {
  const STEM: Vec3[] = [[-0.52, -0.1, 0], [-0.6, 0.8, 0], [-0.42, 1.75, 0], [0.06, 2.4, 0], [0.62, 2.42, 0], [0.98, 2.02, 0]];
  const curve = new THREE.CatmullRomCurve3(STEM.map((point) => new THREE.Vector3(...point)));
  const BELL: Outline = [[0.3, -0.42], [0.225, -0.33], [0.2, -0.18], [0.165, -0.05], [0.09, 0.02], [0, 0.04]];
  const leafy = between("#2f7347", "#6fb765");
  const green: PartOptions = { color: (_, y) => leafy(smoothstep(y, 0, 2.2)), grain: 0.07 };
  const bells = 5;
  return [
    part(limb(STEM, (along) => 0.068 - along * 0.04, fine ? 26 : 9, fine ? 7 : 4), green),
    ...Array.from({ length: bells }, (_, index) => {
      const share = index / (bells - 1);
      const { x, y } = curve.getPointAt(0.58 + share * 0.42);
      const size = 1.16 - share * 0.5;
      const [z, swing] = [(index % 2 ? 1 : -1) * 0.13, (index % 2 ? 1 : -1) * 0.16];
      const at: Vec3 = [x, y - 0.2 * size, z];
      const glass: PartOptions = { at, scale: [size, size, size], rotate: [-swing, 0, swing * 0.4], grain: 0.03 };
      return [
        part(limb([[x, y, 0], [x, y - 0.05, z * 0.8], at], () => 0.018, fine ? 4 : 1, fine ? 5 : 3), green),
        part(turned(fine ? BELL : rough(BELL), fine ? 14 : 7, fine ? 7 : 0, (height) => 0.05 * smoothstep(-height, 0.1, 0.42)), { ...glass, tint: 0.86, glow: 0.5 }),
        // The inside is seen from below, with the light that hangs in it.
        part(turned([[0, 0], [0.15, -0.06], [0.28, -0.41]].reverse().map(([radius, height]) => [-radius, height]), fine ? 12 : 6), { ...glass, color: "#fff6d8", tint: 0.4, glow: 0.9 }),
        part(ball(0.095, fine ? 1 : 0), { at: [x, at[1] - 0.4 * size, z + swing * 0.3 * size], scale: [size, size, size], color: "#fffbe8", tint: 0.2, glow: 1 })
      ];
    }).flat(),
    ...SIDES.map((side, index) =>
      part(
        sheet(fine ? 7 : 3, 2, (along, across) => {
          const half = 0.24 * Math.sin(Math.PI * (0.06 + along * 0.94)) ** 0.8;
          return [-0.52 + side * along * (0.72 - index * 0.1), Math.sin(along * 1.75) * (1.28 - index * 0.22) + Math.abs(across) * half * 0.35, 0.05 * side + across * half];
        }),
        { ...green, footing: 0.2 }
      )
    ),
    ...(fine
      ? around(5, (angle) => part(sheet(2, 1, (along, across) => [along * 0.4, 0.03 + Math.sin(along * 2.2) * 0.17, across * 0.05 * Math.sin(Math.PI * (0.1 + along * 0.9))]), { at: [-0.52, 0, 0], rotate: [0, angle + 0.5, 0], ...green }))
      : [])
  ];
};

// ─── Amphora: the firefly passes over its mouth, and the jar answers ─────

const amphora: Sculpture = (fine) => {
  const JAR: Outline = [[0.2, 0], [0.24, 0.05], [0.42, 0.24], [0.58, 0.52], [0.62, 0.76], [0.54, 0.98], [0.36, 1.13], [0.24, 1.22], [0.21, 1.34], [0.25, 1.42], [0.31, 1.47]];
  const MOUTH: Outline = [[0.31, 1.47], [0.25, 1.46], [0.18, 1.36], [0, 1.3]];
  const clay = between("#8d4a35", "#d98a63");
  const jar = (at: Vec3, size: number, rotate: Vec3, sides: number): THREE.BufferGeometry[] => {
    const placed: PartOptions = { at, scale: [size, size, size], rotate };
    const height = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).sub(new THREE.Vector3(...at)).applyEuler(new THREE.Euler(...rotate).reorder("ZYX")).length() / size;
    return [
      part(turned(fine ? JAR : rough(JAR), sides), { ...placed, color: (x, y, z) => clay(smoothstep(height(x, y, z), 0.1, 1.2)), tint: 0.5, glow: 0.16, grain: 0.04, footing: at[1] < 0 ? 0.3 : 0 }),
      part(turned(MOUTH, sides), { ...placed, color: "#fff0d2", tint: 0.35, glow: 1 }),
      // Painted bands that light up.
      ...[[0.605, 0.6, 0.62, 0.66], [0.6, 0.86, 0.57, 0.92]].map(([below, low, above, high]) =>
        part(turned([[below + 0.012, low], [above + 0.012, high]], sides), { ...placed, color: "#ffe9c4", tint: 0.45, glow: 1 })
      ),
      ...SIDES.map((side) => part(limb([[side * 0.5, 1.02, 0], [side * 0.62, 1.2, 0], [side * 0.5, 1.4, 0], [side * 0.22, 1.36, 0]], () => 0.05, fine ? 10 : 4, fine ? 6 : 3), { ...placed, color: "#b46a4c", tint: 0.55, glow: 0.16, grain: 0.05 }))
    ];
  };
  return [
    ...jar([-0.12, -0.06, 0], 1, [0.03, 0.3, -0.05], fine ? 24 : 9),
    ...jar([0.78, -0.04, 0.24], 0.52, [0.05, -0.6, -0.1], fine ? 16 : 6),
    // One fell over.
    ...jar([-0.72, 0.16, 0.86], 0.36, [1.5, 0.7, 0], fine ? 12 : 5),
    ...(fine
      ? [
          // A wave painted between the bands.
          ...around(16, (angle, index) =>
            part(gem(0.055), { at: [-0.12 + Math.sin(angle) * 0.635, 0.7 + (index % 2) * 0.05, Math.cos(angle) * 0.635], scale: [0.8, 1, 0.35], rotate: [0, angle, 0], color: "#ffe9c4", tint: 0.35, glow: 1 })
          ),
          ...Array.from({ length: 5 }, (_, index) => part(boulder(index + 100, [0.11, 0.03, 0.08], 7), { at: [Math.cos(index * 1.9) * 0.95, 0.03, Math.sin(index * 1.9) * 0.8], color: "#b06a4c", grain: 0.1 }))
        ]
      : [])
  ];
};

// ─── Fern: a frond still rolled up, like the scroll of a violin ──────────

const fern: Sculpture = (fine) => {
  const [middle, wide, narrow] = [1.62, 0.64, 0.13];
  const curl = Array.from({ length: 22 }, (_, index): Vec3 => {
    const along = index / 21;
    const angle = Math.PI * (1 - along * 3.1);
    const reach = wide + (narrow - wide) * along ** 0.85;
    return [Math.cos(angle) * reach, middle + Math.sin(angle) * reach, along * 0.12];
  });
  const stem: Vec3[] = [[-0.3, -0.1, 0], [-0.41, 0.5, 0], [-0.56, 1.1, 0], ...curl];
  const leafy = between("#2f6b45", "#86c063");
  const frond = (at: Vec3, turn: number, size: number, segments: number, sides: number, leaves: number) => {
    const green: PartOptions = {
      at,
      rotate: [0, turn, 0],
      scale: [size, size, size],
      color: (_, y) => leafy(smoothstep(y / size, 0, 1.5)),
      tint: (_, y) => 0.86 * smoothstep(y / size, 0.35, 1.25),
      grain: 0.07
    };
    // The nearer its heart, the more light there is in it.
    const lit = (x: number, y: number, z: number) => 0.75 - 0.6 * smoothstep(Math.hypot(x - at[0], y - at[1] - middle * size, z - at[2]) / size, 0.1, 0.9);
    const leaflet = (index: number) => {
      const [before, here, after] = [stem[index - 1], stem[index], stem[index + 1]];
      const ahead = new THREE.Vector3(...after).sub(new THREE.Vector3(...before)).normalize();
      const out = new THREE.Vector3(-ahead.y, ahead.x, 0);
      return SIDES.map((side) =>
        part(
          sheet(2, 1, (along, across) => {
            const half = 0.06 * Math.sin(Math.PI * (0.2 + along * 0.8)) * across;
            const reach = 0.05 + along * 0.21;
            return [here[0] + out.x * reach + ahead.x * (half + along * 0.07), here[1] + out.y * reach + ahead.y * (half + along * 0.07), here[2] + side * along * 0.16];
          }),
          { ...green, glow: 0.3 }
        )
      );
    };
    return [
      part(limb(stem, (along) => 0.105 - along * 0.055, segments, sides), { ...green, glow: lit }),
      part(ball(0.15, fine ? 1 : 0), { at: [at[0], at[1] + middle * size, at[2] + 0.06 * size], scale: [size, size, size], color: "#fff3cf", tint: 0.35, glow: 1 }),
      ...Array.from({ length: leaves }, (_, index) => leaflet(1 + Math.round((index * 13) / Math.max(1, leaves - 1)))).flat()
    ];
  };
  return [
    ...frond([0, 0, 0], 0, 1, fine ? 60 : 24, fine ? 7 : 4, fine ? 14 : 4),
    ...frond([0.62, 0, -0.2], -0.5, 0.56, fine ? 36 : 14, fine ? 6 : 3, fine ? 7 : 0),
    ...frond([0.28, 0, 0.5], 0.7, 0.36, fine ? 28 : 12, fine ? 5 : 3, fine ? 5 : 0),
    ...around(fine ? 7 : 4, (turn, index) =>
      part(
        sheet(fine ? 5 : 2, fine ? 2 : 1, (along, across) => [0.04 + along * 0.72, 0.05 + Math.sin(along * 2.3) * (0.34 - (index % 3) * 0.07) + Math.abs(across) * 0.03, across * 0.11 * Math.sin(Math.PI * (0.1 + along * 0.9))]),
        { rotate: [0, turn + 0.4, 0], color: (_, y) => leafy(smoothstep(y, 0, 0.7)), grain: 0.09 }
      )
    )
  ];
};

// ─── Harp: the firefly flies through its strings ─────────────────────────

const harp: Sculpture = (fine) => {
  const wood: PartOptions = { color: "#d9b678", tint: 0.74, glow: 0.12, grain: 0.06 };
  const NECK: Vec3[] = [[-0.74, 2.3, 0], [-0.56, 2.6, 0], [-0.2, 2.54, 0], [0.16, 2.24, 0], [0.5, 2.08, 0], [0.86, 2.04, 0]];
  const curve = new THREE.CatmullRomCurve3(NECK.map((point) => new THREE.Vector3(...point))).getPoints(60);
  const under = (x: number) => curve.find((point) => point.x >= x)!.y;
  /** The sound box climbs from the foot of the harp to its shoulder. */
  const box = (x: number) => 0.24 + (x + 0.6) * 1.23;
  const strings = fine ? 11 : 6;
  const section = (x: number, half: number, deep: number): Vec3[] =>
    SIDES.flatMap((side): Vec3[] => [[x, box(x), side * half], [x + deep * 0.78, box(x) - deep * 0.63, side * half * 0.6], [x + deep * 0.35, box(x) - deep * 0.28, side * half * 1.12]]);
  return [
    part(limb(NECK, (along) => 0.08 - along * 0.012, fine ? 26 : 8, fine ? 8 : 4), wood),
    part(limb([[-0.6, 0.05, 0], [-0.71, 0.8, 0], [-0.76, 1.6, 0], [-0.74, 2.34, 0]], (along) => 0.085 - along * 0.02, fine ? 14 : 4, fine ? 9 : 5), { ...wood, footing: 0.25 }),
    part(hull([...section(-0.6, 0.27, 0.26), ...section(0.2, 0.2, 0.24), ...section(0.9, 0.11, 0.13)]), { ...wood, footing: 0.25 }),
    ...Array.from({ length: strings }, (_, index) => {
      const x = -0.56 + (index / (strings - 1)) * 1.2;
      return part(limb([[x, box(x) - 0.02, 0], [x, under(x), 0]], () => (fine ? 0.013 : 0.02), 1, 3), { color: "#fff6dd", tint: 0.45, glow: 1 });
    }),
    part(ball(0.13, fine ? 1 : 0), { at: [-0.74, 2.5, 0], color: "#fff3cf", tint: 0.3, glow: 1 }),
    part(boulder(91, [0.95, 0.24, 0.52], fine ? 24 : 12), { at: [-0.06, 0.04, 0], color: mossy("#8d897d", 0.12), grain: 0.09, footing: 0.25 }),
    ...(fine
      ? [
          // The neck ends in a scroll, and ivy climbs the pillar.
          part(limb(Array.from({ length: 12 }, (_, index): Vec3 => [0.98 - Math.cos(index * 0.6) * (0.13 - index * 0.008), 2.04 + Math.sin(index * 0.6) * (0.13 - index * 0.008), 0]), (along) => 0.05 - along * 0.02, 20, 6), wood),
          ...Array.from({ length: strings }, (_, index) => {
            const x = -0.56 + (index / (strings - 1)) * 1.2;
            return part(gem(0.03), { at: [x, under(x) - 0.06, 0.03], color: "#fff3cf", glow: 0.8 });
          }),
          part(turned([[0.09, 0.98], [0.115, 1.01], [0.115, 1.09], [0.09, 1.12]], 9), { ...wood, at: [-0.725, 0, 0], tint: 0.4, glow: 0.4 }),
          ...Array.from({ length: 12 }, (_, index) => {
            const angle = index * 2.2;
            const y = 0.24 + index * 0.15;
            return part(
              sheet(2, 1, (along, across) => [across * 0.07 * Math.sin(Math.PI * (0.15 + along * 0.85)), along * 0.17, 0.02 + along * 0.05]),
              { at: [-0.64 - y * 0.055 + Math.sin(angle) * 0.075, y, Math.cos(angle) * 0.075], rotate: [0.3, angle, (index % 2 ? 1 : -1) * 0.7], color: index % 3 ? "#5f8f4a" : "#8bbd62", grain: 0.1 }
            );
          })
        ]
      : [])
  ];
};

// ─── Mushrooms: the firefly passes under the tallest, along its lit gills ─

const mushroom: Sculpture = (fine) => {
  const DOME: Outline = [[0.97, 0], [1, 0.1], [0.94, 0.29], [0.76, 0.49], [0.44, 0.63], [0, 0.68]];
  const GILLS: Outline = [[0.12, 0.2], [0.56, 0.12], [0.97, 0]];
  const sides = fine ? 32 : 10;
  const one = ([x, z]: [number, number], height: number, size: number, lean: number, spots: number) => {
    const at: Vec3 = [x + lean, height, z];
    const cap: PartOptions = { at, scale: [size, size, size], rotate: [0, x, -lean * 0.8], grain: 0.05 };
    const gill = (px: number, _: number, pz: number) => Math.floor(((Math.atan2(px - at[0], pz - at[2]) + Math.PI) / (Math.PI * 2)) * sides) % 2;
    return [
      part(limb([[x, -0.1, z], [x - lean * 0.3, height * 0.5, z], [x + lean, height + size * 0.2, z]], (along) => size * (0.25 - along * 0.1), fine ? 10 : 3, fine ? 9 : 4), { color: "#efe6d2", tint: 0.12, glow: 0.12, grain: 0.05, footing: 0.3 }),
      part(turned(fine ? GILLS : rough(GILLS), sides), { ...cap, color: "#fff1dc", tint: (...spot) => 0.35 + gill(...spot) * 0.35, glow: (...spot) => 1 - gill(...spot) * 0.45 }),
      part(turned(fine ? DOME : rough(DOME), fine ? 20 : 10), { ...cap, tint: 0.92, glow: (_, y) => 0.45 - 0.25 * smoothstep(y, height, height + size * 0.7) }),
      ...Array.from({ length: spots }, (_, index) => {
        const [angle, away] = [index * 2.4 + x * 5, 0.25 + 0.62 * Math.sqrt((index + 0.3) / spots)];
        return part(ball(0.1 + (index % 3) * 0.025, 0), { at: [at[0] + Math.sin(angle) * away * size, height + size * 0.67 * Math.sqrt(1 - away * away * 0.86), at[2] + Math.cos(angle) * away * size], scale: [size, size * 0.55, size], color: "#fff8ea", glow: 0.85 });
      }),
      ...(fine ? [part(turned([[0.13, 0], [0.27, -0.03], [0.24, 0.03], [0.13, 0.07]], 14), { at: [x + lean * 0.5, height * 0.8, z], scale: [size, size, size], color: "#f7efdd", tint: 0.2, grain: 0.05 })] : [])
    ];
  };
  return [
    ...one([-0.44, -0.08], 1.92, 0.82, 0.06, fine ? 11 : 4),
    ...one([0.62, 0.08], 0.94, 0.5, -0.05, fine ? 7 : 2),
    ...one([0.16, 0.62], 0.5, 0.32, 0.03, fine ? 5 : 0),
    ...(fine ? one([-0.82, 0.55], 0.32, 0.2, 0, 3) : [])
  ];
};

// ─── Shell: open like a fan, over its pearl ──────────────────────────────

const shell: Sculpture = (fine) => {
  const RIBS = 9;
  /** `along` runs from the hinge to the lip; `hollow` is how far it bulges backwards. */
  const valve = (size: number, hollow: number, rows: number, columns: number) =>
    sheet(rows, columns, (along, across) => {
      const rib = Math.cos(across * Math.PI * RIBS);
      const reach = along * size * (0.8 + 0.2 * Math.cos(across * 1.5)) * (1 + rib * 0.035);
      const angle = across * 1.08;
      return [Math.sin(angle) * reach, Math.cos(angle) * reach, -hollow * Math.sin(along * 2) * (1 - 0.35 * across * across) + rib * along * size * 0.03];
    });
  const pearly = between("#fff6e6", "#ffffff");
  const banded = (hinge: Vec3, size: number): PartOptions => ({
    at: hinge,
    color: (x) => pearly(Math.abs(x)),
    tint: (x, y, z) => 0.5 + 0.4 * (0.5 + 0.5 * Math.sin((Math.hypot(x - hinge[0], y - hinge[1], z - hinge[2]) / size) * 15)),
    glow: (x, y, z) => 0.15 + 0.5 * smoothstep(Math.hypot(x - hinge[0], y - hinge[1], z - hinge[2]) / size, 0.5, 1),
    grain: 0.03
  });
  const under = SIDES.map((side) => hull([[side * 0.04, 0.06, -0.62], [side * 0.56, 0.12, -0.52], [side * 0.5, 0.5, -0.56], [side * 0.04, 0.6, -0.58], [side * 0.04, 0.2, -0.24], [side * 0.46, 0.2, -0.26]]));
  return [
    part(valve(1.85, 0.3, fine ? 9 : 3, fine ? 54 : 18), { ...banded([0, 0.24, -0.42], 1.85), rotate: [-0.16, 0, 0] }),
    // The other half lies in the sand like a bowl, and holds the pearl.
    part(valve(1.4, -0.34, fine ? 6 : 2, fine ? 36 : 18), { ...banded([0, 0.2, -0.46], 1.4), rotate: [1.24, 0, 0] }),
    ...under.map((hinge) => part(hinge, { color: "#fff1dc", tint: 0.7, grain: 0.05 })),
    part(ball(0.29, fine ? 3 : 1), { at: [0, 0.5, 0.16], color: "#fffaf0", tint: 0.25, glow: 1 }),
    part(boulder(97, [1.05, 0.2, 0.92], fine ? 34 : 14), { at: [0, -0.02, 0.08], color: "#dcca9f", grain: 0.05, footing: 0.15 }),
    ...(fine
      ? around(9, (angle, index) =>
          part(ball(0.04 + (index % 3) * 0.02, 1), { at: [Math.cos(angle) * (0.44 + (index % 2) * 0.16), 0.32 + (index % 3) * 0.03, 0.2 + Math.sin(angle) * 0.34], color: "#fffaf0", tint: 0.3, glow: 0.7 })
        )
      : [])
  ];
};

// ─── Drum: the firefly dances over its skin ──────────────────────────────

const drum: Sculpture = (fine) => {
  const BODY: Outline = [[0.44, 0], [0.45, 0.06], [0.34, 0.2], [0.28, 0.4], [0.31, 0.56], [0.46, 0.76], [0.6, 0.98], [0.63, 1.14]];
  const sides = fine ? 24 : 10;
  const wood = between("#5d3b29", "#a9744c");
  const strands = fine ? 12 : 5;
  const rim = (y: number, thick: number): THREE.BufferGeometry => new THREE.TorusGeometry(y > 1 ? 0.65 : 0.45, thick, fine ? 5 : 3, sides).rotateX(Math.PI / 2).translate(0, y, 0);
  return [
    part(turned(fine ? BODY : rough(BODY), sides), { color: (_, y) => wood(smoothstep(y, 0, 1.1)), tint: 0.22, grain: 0.05, footing: 0.3 }),
    // The skin, brightest in the middle.
    part(turned([[0.65, 1.14], [0.62, 1.2], [0.4, 1.215], [0.17, 1.22], [0, 1.22]], sides), { color: "#fff1e6", tint: (x, _, z) => 0.4 + 0.45 * smoothstep(Math.hypot(x, z), 0.15, 0.5), glow: 1 }),
    part(rim(1.1, 0.04), { tint: 0.9, glow: 0.5 }),
    part(rim(0.68, 0.028), { tint: 0.9, glow: 0.5 }),
    // Cords drawn up and down between the two rings.
    ...around(strands * 2, (angle, index) => {
      const next = angle + Math.PI / strands;
      const [from, to] = index % 2 ? [1.1, 0.68] : [0.68, 1.1];
      const at = (turn: number, y: number): Vec3 => [Math.sin(turn) * (y > 1 ? 0.65 : 0.46), y, Math.cos(turn) * (y > 1 ? 0.65 : 0.46)];
      return part(limb([at(angle, from), at(next, to)], () => 0.017, 1, 3), { color: "#fff1e6", tint: 0.55, glow: 0.35 });
    }),
    part(boulder(121, [0.72, 0.12, 0.66], fine ? 22 : 10), { at: [0, 0, 0], color: mossy("#7d776d", 0.05), grain: 0.09, footing: 0.2 }),
    ...(fine
      ? [
          // Two sticks leaning on it, and signs burnt in the foot.
          ...SIDES.map((side) => part(limb([[side * 0.5 + 0.18, 0.02, 0.62], [side * 0.34 + 0.1, 0.9, 0.62], [side * 0.3 + 0.08, 1.12, 0.6]], (along) => 0.024 + along * 0.006, 4, 6), { color: "#c99a68", grain: 0.05 })),
          ...SIDES.map((side) => part(ball(0.07), { at: [side * 0.3 + 0.08, 1.16, 0.6], color: "#fff1e6", tint: 0.6, glow: 0.6 })),
          ...around(9, (angle) => part(gem(0.045), { at: [Math.sin(angle) * 0.3, 0.42, Math.cos(angle) * 0.3], scale: [0.7, 1.4, 0.4], rotate: [0, angle, 0], color: "#fff1e6", tint: 0.4, glow: 1 }))
        ]
      : [])
  ];
};

export const SCULPTURES: Record<SoundObjectVisual["model"], Sculpture> = {
  statue, arch, crystal, flower, bird, tree, rock, crab, temple, waterfall,
  bellflower, fern, amphora, harp, shell, mushroom, drum
};
