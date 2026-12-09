import { describe, expect, it } from "vitest";
import {
  checkAnswer,
  ctaState,
  currentLevel,
  levels,
  isOpenable,
  nextUnfinished,
  score,
} from "../../shared/domain/challenges";
import { makeProgress } from "../fixtures/challenges";

describe("score", () => {
  it("count the finished challenges", () => {
    expect(score(makeProgress(0))).toBe(0);
    expect(score(makeProgress(4))).toBe(4);
  });

  it("count a revealed challenge as finished", () => {
    const progress = makeProgress(0, {
      1: { finished: true, revealed: true, wrongAttempts: 2 },
    });
    expect(score(progress)).toBe(1);
  });

  it("are not lowered by wrong attempts", () => {
    const clean = makeProgress(3);
    const messy = makeProgress(3, {
      1: { wrongAttempts: 1 },
      4: { wrongAttempts: 1 },
    });
    expect(score(messy)).toBe(score(clean));
  });
});

describe("next challenge", () => {
  it("is the first unfinished one, or none when all are finished", () => {
    expect(nextUnfinished(makeProgress(0))).toBe(1);
    expect(nextUnfinished(makeProgress(9))).toBe(10);
    expect(nextUnfinished(makeProgress(10))).toBeNull();
  });

  it("only finished challenges and the next one can be opened", () => {
    const progress = makeProgress(2);
    expect([1, 2, 3, 4].map((n) => isOpenable(progress, n))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});

describe("call to action", () => {
  it.each([
    [0, "start"],
    [1, "continue"],
    [9, "continue"],
    [10, "review"],
  ] as const)("at %i finished is %s", (finished, expected) => {
    expect(ctaState(makeProgress(finished))).toBe(expected);
  });
});

describe("the checks the page makes before saving", () => {
  const progress = makeProgress(2);

  it("accepts one of four options for the next challenge", () => {
    expect(checkAnswer(progress, 3, "d", false)).toEqual({ ok: true });
  });

  it("refuses a bad option", () => {
    expect(checkAnswer(progress, 3, "e", false)).toEqual({
      ok: false,
      reason: "badOption",
    });
    expect(checkAnswer(progress, 3, undefined, false).ok).toBe(false);
  });

  it("refuses a challenge that is not the next one", () => {
    for (const number of [1, 4, 0, 11]) {
      expect(checkAnswer(progress, number, "a", false)).toEqual({
        ok: false,
        reason: "wrongChallenge",
      });
    }
  });

  it("refuses while a save is in flight", () => {
    expect(checkAnswer(progress, 3, "a", true)).toEqual({
      ok: false,
      reason: "saving",
    });
  });
});

describe("levels", () => {
  it.each([
    [0, 1, 1],
    [1, 1, 2],
    [2, 2, 3],
    [4, 3, 5],
    [9, 5, 10],
    [10, 5, null],
  ])("with %i finished the level is %i", (finished, level, next) => {
    const progress = makeProgress(finished);
    expect(currentLevel(progress)).toBe(level);
    expect(nextUnfinished(progress)).toBe(next);
  });

  it("groups the challenges in pairs with a state for each", () => {
    const path = levels(makeProgress(3));
    expect(path.map((level) => level.steps.map((step) => step.number))).toEqual(
      [
        [1, 2],
        [3, 4],
        [5, 6],
        [7, 8],
        [9, 10],
      ],
    );
    expect(path.map((level) => level.state)).toEqual([
      "completed",
      "current",
      "locked",
      "locked",
      "locked",
    ]);
    expect(path[1].steps.map((step) => step.state)).toEqual([
      "completed",
      "current",
    ]);
    expect(path[2].steps.map((step) => step.state)).toEqual([
      "locked",
      "locked",
    ]);
  });

  it("completes every level when all are finished", () => {
    const states = levels(makeProgress(10)).map((level) => level.state);
    expect(new Set(states)).toEqual(new Set(["completed"]));
  });

  it("counts a revealed challenge as finished", () => {
    const progress = makeProgress(1, {
      2: { finished: true, revealed: true, wrongAttempts: 2 },
    });
    expect(levels(progress)[0].state).toBe("completed");
    expect(currentLevel(progress)).toBe(2);
  });
});
