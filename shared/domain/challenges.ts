/** Money Mastery: the rules the page can check without knowing any answer. */

export const CHALLENGE_COUNT = 10;
export const LEVEL_COUNT = 5;
const CHALLENGES_PER_LEVEL = CHALLENGE_COUNT / LEVEL_COUNT;
export const OPTION_IDS = ["a", "b", "c", "d"] as const;

export type OptionId = (typeof OPTION_IDS)[number];
export type AnswerResult = "correct" | "wrong" | "revealed" | "finished";
export type CtaState = "start" | "continue" | "review";

export interface ChallengeEntry {
  number: number;
  wrongAttempts: number;
  finished: boolean;
  revealed: boolean;
  /** Only present once the challenge is finished. */
  correctOption: OptionId | null;
  explanationKey: string | null;
}

export interface ChallengeProgress {
  challenges: ChallengeEntry[];
}

export interface AnswerResponse {
  result: AnswerResult;
  challenge: ChallengeEntry;
}

export type AnswerRefusal = "badOption" | "wrongChallenge" | "saving";
export type AnswerCheck = { ok: true } | { ok: false; reason: AnswerRefusal };

export function isOptionId(value: unknown): value is OptionId {
  return OPTION_IDS.some((option) => option === value);
}

/** The score is counted from finished challenges, never taken from a stored number. */
export function score(progress: ChallengeProgress): number {
  return progress.challenges.filter((entry) => entry.finished).length;
}

export function nextUnfinished(progress: ChallengeProgress): number | null {
  const next = progress.challenges.find((entry) => !entry.finished);
  return next ? next.number : null;
}

export function ctaState(progress: ChallengeProgress): CtaState {
  const finished = score(progress);
  if (finished === 0) return "start";
  return finished >= CHALLENGE_COUNT ? "review" : "continue";
}

export function entryFor(
  progress: ChallengeProgress,
  number: number,
): ChallengeEntry | undefined {
  return progress.challenges.find((entry) => entry.number === number);
}

/** A challenge can be opened when it is finished or is the next one to play. */
export function isOpenable(
  progress: ChallengeProgress,
  number: number,
): boolean {
  return (
    entryFor(progress, number)?.finished === true ||
    nextUnfinished(progress) === number
  );
}

export type PathState = "completed" | "current" | "locked";

export interface Step {
  number: number;
  state: PathState;
}

export interface Level {
  number: number;
  state: PathState;
  steps: Step[];
}

function stepState(entry: ChallengeEntry, next: number | null): PathState {
  if (entry.finished) return "completed";
  return entry.number === next ? "current" : "locked";
}

function levelState(steps: Step[]): PathState {
  if (steps.every((step) => step.state === "completed")) return "completed";
  return steps.some((step) => step.state === "current") ? "current" : "locked";
}

/** The loaded challenges grouped in pairs, in playing order. */
export function levels(progress: ChallengeProgress): Level[] {
  const next = nextUnfinished(progress);
  return Array.from({ length: LEVEL_COUNT }, (_, index) => {
    const first = index * CHALLENGES_PER_LEVEL;
    const steps = progress.challenges
      .slice(first, first + CHALLENGES_PER_LEVEL)
      .map((entry) => ({
        number: entry.number,
        state: stepState(entry, next),
      }));
    return { number: index + 1, state: levelState(steps), steps };
  });
}

/** The level holding the next challenge, or the last one when all are finished. */
export function currentLevel(progress: ChallengeProgress): number {
  const next = nextUnfinished(progress);
  return next === null ? LEVEL_COUNT : Math.ceil(next / CHALLENGES_PER_LEVEL);
}

/** What the page can check before it asks the server to save an answer. */
export function checkAnswer(
  progress: ChallengeProgress,
  number: number,
  option: unknown,
  saving: boolean,
): AnswerCheck {
  if (saving) return { ok: false, reason: "saving" };
  if (!isOptionId(option)) return { ok: false, reason: "badOption" };
  if (nextUnfinished(progress) !== number)
    return { ok: false, reason: "wrongChallenge" };
  return { ok: true };
}

/** Replaces one challenge with what the server saved. */
export function withEntry(
  progress: ChallengeProgress,
  saved: ChallengeEntry,
): ChallengeProgress {
  return {
    challenges: progress.challenges.map((entry) =>
      entry.number === saved.number ? saved : entry,
    ),
  };
}
