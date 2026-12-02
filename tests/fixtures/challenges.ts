import type {
  ChallengeEntry,
  ChallengeProgress,
} from "../../shared/domain/challenges";

/** Progress with the first `finished` challenges done and the rest untouched. */
export function makeProgress(
  finished = 0,
  overrides: Partial<Record<number, Partial<ChallengeEntry>>> = {},
): ChallengeProgress {
  return {
    challenges: Array.from({ length: 10 }, (_, index) => {
      const number = index + 1;
      const done = number <= finished;
      return {
        number,
        wrongAttempts: 0,
        finished: done,
        revealed: false,
        correctOption: done ? "b" : null,
        explanationKey: done ? `quest.mastery.${number}.explanation` : null,
        ...overrides[number],
      } satisfies ChallengeEntry;
    }),
  };
}
