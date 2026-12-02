// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "../../shared/i18n";
import type {
  AnswerOutcome,
  ChallengeState,
} from "../../shared/api/use-challenge-progress";
import type { ChallengeProgress } from "../../shared/domain/challenges";
import { ChallengePanel } from "../../src/quest/ChallengePanel";
import { makeProgress } from "../fixtures/challenges";

afterEach(cleanup);

const t = (key: Parameters<typeof translate>[1]) => translate("en", key);

/** The answer button for an option, found by its position in the list. */
function option(id: "a" | "b" | "c" | "d") {
  const buttons = within(screen.getByRole("list")).getAllByRole("button");
  return buttons["abcd".indexOf(id)];
}

function renderPanel(
  state: ChallengeState,
  onAnswer = vi.fn(),
  selected: number | null = null,
) {
  const onSelect = vi.fn();
  render(
    <ChallengePanel
      state={state}
      saving={false}
      selected={selected}
      t={t}
      onSelect={onSelect}
      onAnswer={onAnswer}
      onRetry={vi.fn()}
    />,
  );
  return { onSelect, user: userEvent.setup() };
}

function setup(
  progress: ChallengeProgress,
  outcome: AnswerOutcome = { status: "failed", unreachable: false },
  selected: number | null = null,
) {
  const onAnswer = vi.fn(() => Promise.resolve(outcome));
  return {
    onAnswer,
    ...renderPanel({ status: "ready", progress }, onAnswer, selected),
  };
}

describe("challenge panel", () => {
  it("opens at the next unfinished challenge", () => {
    setup(makeProgress(2));
    expect(screen.getByText("Challenge 3 of 10")).toBeTruthy();
  });

  it("sends the chosen option for the current challenge", async () => {
    const { user, onAnswer } = setup(makeProgress(0));
    await user.click(option("b"));
    expect(onAnswer).toHaveBeenCalledWith(1, "b");
  });

  it("invites one more try after a wrong answer, in text", () => {
    setup(makeProgress(0, { 1: { wrongAttempts: 1 } }));
    expect(screen.getByRole("status").textContent).toContain(
      "Not correct. Try once more.",
    );
    expect(screen.queryByText(/Correct answer/)).toBeNull();
  });

  it("shows the answer and explanation after a second wrong answer", () => {
    setup(
      makeProgress(1, {
        1: { finished: true, revealed: true, wrongAttempts: 2 },
      }),
      undefined,
      1,
    );
    expect(screen.getByRole("status").textContent).toContain(
      "The right answer is marked below.",
    );
    expect(screen.getByText(/Correct answer/)).toBeTruthy();
    expect(screen.getByText(/Paying only the minimum/)).toBeTruthy();
  });

  it("shows the explanation after a right answer and moves on", async () => {
    const progress = makeProgress(1);
    const { user, onSelect } = renderPanel(
      { status: "ready", progress },
      vi.fn(),
      1,
    );
    await user.click(screen.getByRole("button", { name: "Next challenge" }));
    expect(onSelect).toHaveBeenLastCalledWith(2);
  });

  it("locks challenges that are not reachable yet", () => {
    setup(makeProgress(1));
    const locked = screen.getByRole("button", { name: "Challenge 5, locked" });
    expect((locked as HTMLButtonElement).disabled).toBe(true);
  });

  it("works with the keyboard", async () => {
    const { user, onAnswer } = setup(makeProgress(0));
    option("a").focus();
    await user.keyboard("{Enter}");
    expect(onAnswer).toHaveBeenCalledTimes(1);
  });

  it("says so when the server cannot be reached", async () => {
    const { user } = setup(makeProgress(0), {
      status: "failed",
      unreachable: true,
    });
    await user.click(option("a"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Could not reach the server",
    );
  });

  it("says so when a save fails and keeps the same challenge", async () => {
    const { user } = setup(makeProgress(0));
    await user.click(option("a"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "could not be saved",
    );
    expect(screen.getByText("Challenge 1 of 10")).toBeTruthy();
  });

  it("shows a message and no challenge after a load error", () => {
    renderPanel({ status: "error" });
    expect(screen.getByRole("alert").textContent).toContain("Could not load");
    expect(screen.queryByText(/Challenge 1 of 10/)).toBeNull();
  });
});
