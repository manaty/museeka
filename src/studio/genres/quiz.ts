import { childrenOf, GENRES, PARENTS, type GenreId } from "../../compose/genres";
import { createSeededRandom } from "../../generation/random";

/** A genre to recognise by ear, among others. */
export type Round = { answer: GenreId; choices: GenreId[] };

const ROUNDS = 5;
const CHOICES = 4;
/** After these, the others are close relatives. */
const EASY = 2;

/** Whether two genres share some of their water: one feeds the other, or the same one feeds both. */
export const areKin = (one: GenreId, other: GenreId) =>
  childrenOf(one).includes(other) || childrenOf(other).includes(one) || PARENTS[one].some((parent) => PARENTS[other].includes(parent));

/** A few rounds, from the easiest to the hardest. The choices always go down the river, so that their order gives nothing away. */
export function quizOf(seed: number): Round[] {
  const random = createSeededRandom(seed);
  const shuffled = (ids: readonly GenreId[]) => ids.map((id) => ({ id, key: random() })).sort((a, b) => a.key - b.key).map(({ id }) => id);
  return shuffled(GENRES).slice(0, ROUNDS).map((answer, round) => {
    const wanted = (id: GenreId) => areKin(id, answer) === round >= EASY;
    const others = shuffled(GENRES.filter((id) => id !== answer));
    const chosen = [...others.filter(wanted), ...others.filter((id) => !wanted(id))].slice(0, CHOICES - 1);
    return { answer, choices: GENRES.filter((id) => id === answer || chosen.includes(id)) };
  });
}
