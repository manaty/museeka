import { far, FIVE, on, parts, readWheel, section, tide } from "./notation";
import { newPieceId, type Piece } from "./piece";

export const SCENES = ["forest", "village", "stars", "ocean", "peaks", "tavern", "memory", "battle", "cave", "arcade", "blank"] as const;
export type SceneId = (typeof SCENES)[number];

export type Start = Omit<Piece, "version" | "id" | "name" | "updatedAt">;

/** Pieces that already sound like somewhere, ready to be made one's own. */
export const STARTS: Record<SceneId, Start> = {
  forest: {
    world: "forest",
    tonic: 5,
    mode: "lydian",
    tempo: 92,
    meter: "3/4",
    sections: [
      section(
        [on(0, "seventh"), on(0, "seventh"), on(1), on(1), on(5, "seventh"), on(2), on(1), on(4, "sus4")],
        "4:2 4:3 4:4 8:6 4:4",
        {},
        { shift: 1 },
        { shift: 2 },
        { shift: 1, ending: "question" }
      ),
      section(
        [on(5), on(2, "seventh"), on(1), on(0, "seventh"), on(5), on(2, "seventh"), on(1), on(4)],
        "8:9 4:8 4:7 8:6",
        {},
        { shift: -2 },
        {},
        { shift: -1, ending: "question" }
      )
    ],
    tide: tide([0, 2], [0, 4], [1, 5], [0, 6]),
    parts: parts(["cascade", "harp"], ["melody", "flute"], ["pad", "strings"], ["bass", "cello", 0.8], ["counter", "horn", 0.8], ["drums", "soft", 0.7]),
    wheel: readWheel({
      cascade: "0.2.3.5.4.3.",
      chords: "............",
      bass: "0.......1...",
      low: "X...........",
      bright: "........x...",
      grain: "x...X...x...",
      wood: "......x...x."
    }),
    counter: "thread",
    magnet: true
  },

  village: {
    world: "village",
    tonic: 7,
    mode: "major",
    tempo: 104,
    meter: "4/4",
    sections: [
      section(
        [on(0), on(6), on(5), on(3), on(0), on(6), on(3), on(4)],
        "4:4 2:5 2:4 4:2 4:4 2:6 2:4 2:2 2:1 8:1",
        {},
        { ending: "answer" },
        { shift: 2 },
        { ending: "question" }
      ),
      section(
        [on(3, "seventh"), on(0), on(1, "seventh"), on(4)],
        "6:7 2:6 8:4 6:5 2:4 8:2",
        {},
        { shift: 1, ending: "question" }
      )
    ],
    tide: tide([0, 3], [0, 5], [1, 4], [1, 5], [0, 6]),
    parts: parts(["pad", "guitar"], ["melody", "ocarina"], ["bass", "bass"], ["drums", "hands", 0.8], ["cascade", "harp", 0.7], ["counter", "flute", 0.6]),
    wheel: readWheel({
      cascade: "2...4.3.5...4.3.",
      chords: "X...x.x...x.x...",
      bass: "0.....0.1.....3.",
      low: "X.....x.X.......",
      bright: "....X.......X..x",
      grain: "x.x.x.x.x.x.x.x.",
      wood: "...x......x....."
    }),
    counter: "shadow",
    magnet: true
  },

  stars: {
    world: "stars",
    tonic: 1,
    mode: "major",
    tempo: 72,
    meter: "4/4",
    sections: [
      section(
        [on(0, "ninth"), on(6), on(5, "seventh"), on(2), on(3, "seventh"), on(0), on(1, "seventh"), on(4, "sus4")],
        "4:4 4:7 6:8 2:7 8:6 8:4",
        {},
        {},
        { shift: 2 },
        { shift: 1, ending: "question" }
      ),
      section(
        [on(3, "seventh"), on(4), on(2, "seventh"), on(5, "seventh"), on(3, "seventh"), on(4), on(0, "ninth"), on(0)],
        "6:4 2:5 8:7 12:8 4:7",
        {},
        { shift: -1 },
        { shift: 1 },
        { ending: "answer" }
      )
    ],
    tide: tide([0, 2], [0, 4], [1, 5], [0, 6]),
    parts: parts(["pad", "mist"], ["melody", "piano"], ["cascade", "musicbox", 0.8], ["bass", "sub"], ["counter", "cello"], ["drums", "soft", 0.6]),
    wheel: readWheel({
      cascade: "2.3.5.4.6.5.4.3.",
      chords: "................",
      bass: "0.........1.....",
      low: "X.........x.....",
      bright: "........x.......",
      grain: "..x...x...x...x.",
      wood: "................"
    }),
    counter: "thread",
    magnet: true
  },

  ocean: {
    world: "ocean",
    tonic: 2,
    mode: "mixolydian",
    tempo: 66,
    meter: "6/8",
    sections: [
      section(
        [on(0), on(0), on(6), on(3), on(0), on(4), on(6), on(3)],
        "6:0 4:4 2:5 4:4 2:3 6:4",
        {},
        { shift: -1 },
        { shift: 3 },
        { shift: -1, ending: "answer" }
      ),
      section(
        [on(3), on(0), on(6), on(0), on(3), on(5), on(6), on(4)],
        "4:7 2:6 6:5 4:4 2:5 6:7",
        {},
        { shift: -1 },
        {},
        { shift: 1, ending: "question" }
      )
    ],
    tide: tide([0, 3], [0, 5], [1, 4, "dorian"], [0, 6]),
    parts: parts(["cascade", "harp"], ["pad", "strings"], ["melody", "horn"], ["bass", "bass"], ["counter", "choir", 0.8], ["drums", "taiko", 0.6]),
    wheel: readWheel({
      cascade: "0.2.4.5.4.2.",
      chords: "............",
      bass: "0.....1...2.",
      low: "X.........x.",
      bright: "......X.....",
      grain: "x...x.x...x.",
      wood: "............"
    }),
    counter: "thread",
    magnet: true
  },

  peaks: {
    world: "peaks",
    tonic: 4,
    mode: "major",
    tempo: 80,
    meter: "4/4",
    sections: [
      section(
        [on(0), on(3), on(0), on(5), on(2), on(3), on(1, "seventh"), on(4, "sus4")],
        "6:0 2:2 4:4 4:7 6:5 2:4 8:3",
        {},
        { ending: "question" },
        { shift: 2 },
        { shift: 1, ending: "question" }
      ),
      section(
        [on(5), on(3), on(0), on(4), on(5), on(3), on(5), on(6)],
        "8:9 4:8 4:7 12:5 4:4",
        {},
        { shift: -1 },
        {},
        { shift: -2, ending: "question" }
      )
    ],
    tide: tide([0, 2], [0, 3], [1, 5, "minor"], [0, 6]),
    parts: parts(["pad", "choir"], ["melody", "violin"], ["counter", "horn", 0.8], ["bass", "cello", 0.9], ["drums", "taiko", 0.6], ["cascade", "bells", 0.6]),
    wheel: readWheel({
      cascade: "2.4.5.4.6.4.5.4.",
      chords: "................",
      bass: "0.......1.....3.",
      low: "X.....x.X.......",
      bright: "............X...",
      grain: "x...x...x...x...",
      wood: "................"
    }),
    counter: "echo",
    magnet: true
  },

  tavern: {
    world: "village",
    tonic: 2,
    mode: "dorian",
    tempo: 112,
    meter: "6/8",
    sections: [
      section(
        [on(0), on(6), on(0), on(4), on(0), on(3), on(6), on(0)],
        "2:0 2:2 2:4 4:4 2:5 4:4 2:2 4:1 2:2",
        {},
        { shift: 2 },
        {},
        { ending: "answer" }
      ),
      section(
        [on(2), on(6), on(3), on(0), on(2), on(6), on(4), on(4)],
        "4:7 2:6 4:4 2:6 4:7 2:8 6:9",
        {},
        { shift: -2 },
        {},
        { shift: -3, ending: "question" }
      )
    ],
    tide: tide([0, 3], [0, 5], [1, 5], [0, 6]),
    parts: parts(["pad", "guitar"], ["drums", "hands"], ["melody", "violin"], ["bass", "bass"], ["counter", "flute", 0.7], ["cascade", "harp", 0.6]),
    wheel: readWheel({
      cascade: "2.4.5.4.5.6.",
      chords: "X...x.X...x.",
      bass: "0...0.1.....",
      low: "X.....x...x.",
      bright: "......X....x",
      grain: "X.x.x.X.x.x.",
      wood: "....x.....x."
    }),
    counter: "shadow",
    magnet: true
  },

  memory: {
    world: "peaks",
    tonic: 9,
    mode: "minor",
    tempo: 80,
    meter: "3/4",
    sections: [
      section(
        [on(0, "ninth"), on(5, "seventh"), on(3), FIVE, on(0), on(5, "seventh"), on(6), on(0)],
        "6:4 2:3 4:2 8:0 4:2",
        {},
        { shift: 1 },
        { shift: 2 },
        { ending: "answer" }
      ),
      section(
        [on(2), on(6), on(5, "seventh"), on(2), on(3, "seventh"), on(0), on(1), FIVE],
        "4:4 4:6 4:7 8:8 4:6",
        {},
        { shift: -1 },
        { shift: -2 },
        { shift: -3, ending: "question" }
      )
    ],
    tide: tide([0, 2], [0, 4], [1, 5], [0, 3, "major"]),
    parts: parts(["cascade", "piano", 0.8], ["melody", "piano"], ["pad", "strings"], ["counter", "cello"], ["bass", "sub", 0.8], ["drums", "soft", 0.5]),
    wheel: readWheel({
      cascade: "0.2.3.4.3.2.",
      chords: "............",
      bass: "0...........",
      low: "X...........",
      bright: "........x...",
      grain: "....x...x...",
      wood: "............"
    }),
    counter: "thread",
    magnet: true
  },

  battle: {
    world: "peaks",
    tonic: 2,
    mode: "minor",
    tempo: 148,
    meter: "4/4",
    sections: [
      section(
        [on(0), on(0), on(5), on(5), on(6), on(6), on(0), FIVE],
        "6:0 2:2 8:4 6:5 2:4 4:2 4:3",
        {},
        { shift: 2 },
        { shift: 3 },
        { shift: 4, ending: "question" }
      ),
      section(
        [on(5), on(6), on(0), on(0), on(5), on(6), on(2), FIVE],
        "12:7 4:6 12:8 4:7",
        {},
        { shift: 1 },
        {},
        { shift: 1, ending: "question" }
      )
    ],
    tide: tide([0, 3], [0, 4], [1, 5], [0, 6]),
    parts: parts(["cascade", "bows"], ["drums", "taiko"], ["melody", "horn"], ["bass", "bass"], ["pad", "strings"], ["counter", "choir"]),
    wheel: readWheel({
      cascade: "2.224.2.3.224.3.",
      chords: "X..x..X.X..x..x.",
      bass: "0.0.0.0.0.0.0.3.",
      low: "X..x..X...X..x..",
      bright: "....X.......X.xX",
      grain: "x.xxx.xxx.xxx.xx",
      wood: "................"
    }),
    counter: "thread",
    magnet: true
  },

  cave: {
    world: "deep",
    tonic: 4,
    mode: "phrygian",
    tempo: 58,
    meter: "4/4",
    sections: [
      section(
        [on(0, "ninth"), on(1, "seventh"), on(0), on(6)],
        "6:4 2:5 8:4 4:- 4:2 8:1",
        {},
        { mirror: true, ending: "question" }
      ),
      section(
        [on(3), on(2, "seventh"), on(1, "seventh"), on(0)],
        "4:- 4:7 8:8 8:5 8:-",
        {},
        { shift: -2, ending: "answer" }
      )
    ],
    tide: tide([0, 2], [0, 3], [1, 4], [0, 5], [1, 3]),
    parts: parts(["pad", "mist"], ["melody", "musicbox"], ["bass", "sub"], ["counter", "choir", 0.9], ["cascade", "harp", 0.6], ["drums", "taiko", 0.4]),
    wheel: readWheel({
      cascade: "3...5.....4...6.",
      chords: "................",
      bass: "0...............",
      low: "X.....x.........",
      bright: "................",
      grain: "................",
      wood: "..........x..x.."
    }),
    counter: "thread",
    magnet: true
  },

  arcade: {
    world: "arcade",
    tonic: 0,
    mode: "major",
    tempo: 146,
    meter: "4/4",
    sections: [
      section(
        [on(0), on(4), on(5), on(3)],
        "2:4 2:- 2:4 2:7 4:6 4:4",
        {},
        { shift: 1 },
        { shift: 2 },
        { ending: "answer" }
      ),
      section(
        [far(5, 8, true), far(6, 10, true), on(0), on(0)],
        "4:7 2:6 2:7 2:8 2:7 4:4",
        {},
        { shift: 1 },
        { shift: 2 },
        { ending: "answer" }
      )
    ],
    tide: tide([0, 3], [0, 5], [1, 5], [0, 6]),
    parts: parts(["bass", "chipbass"], ["drums", "retro"], ["melody", "chip"], ["cascade", "chip", 0.6], ["pad", "mist", 0.6], ["counter", "musicbox", 0.6]),
    wheel: readWheel({
      cascade: "3456345634563456",
      chords: "................",
      bass: "0.2.0.2.0.2.0.3.",
      low: "X.....X.X.......",
      bright: "....X.......X...",
      grain: "x.x.x.x.x.x.x.xx",
      wood: "................"
    }),
    counter: "echo",
    magnet: true
  },

  blank: {
    tonic: 0,
    mode: "major",
    tempo: 90,
    meter: "4/4",
    sections: [section([on(0), on(0), on(0), on(0)], "4:0 4:0 4:0 4:0", {}, {}, {}, {})],
    tide: tide([0, 6]),
    parts: parts(["pad", "mist"], ["melody", "piano"], ["bass", "bass"], ["cascade", "harp"], ["drums", "soft"], ["counter", "cello"]),
    wheel: readWheel({
      cascade: "................",
      chords: "................",
      bass: "................",
      low: "................",
      bright: "................",
      grain: "................",
      wood: "................"
    }),
    counter: "thread",
    magnet: true
  }
};

export function startPiece(scene: SceneId, name: string): Piece {
  return { version: 1, id: newPieceId(), name, ...structuredClone(STARTS[scene]), updatedAt: Date.now() };
}
