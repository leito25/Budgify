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
  const list = document.querySelector<HTMLElement>(".mastery-options")!;
  const buttons = within(list).getAllByRole("button");
  return buttons["abcd".indexOf(id)];
}

/** A path step by its accessible name. */
const step = (name: string) =>
  document.querySelector<HTMLElement>(`[aria-label="${name}"]`)!;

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

  it("shows five levels, each with its milestone", () => {
    setup(makeProgress(3));
    expect(
      screen
        .getAllByRole("heading", { level: 2, name: /^Level/ })
        .map((heading) => heading.textContent),
    ).toEqual(["Level 1", "Level 2", "Level 3", "Level 4", "Level 5"]);
    expect(screen.getByText("Level 1, complete")).toBeTruthy();
    expect(screen.getByText("Level 2, in progress")).toBeTruthy();
    expect(screen.getByText("Level 3, locked")).toBeTruthy();
  });

  it.each([
    ["Challenge 1, finished", "completed"],
    ["Challenge 4, next to play", "current"],
    ["Challenge 5, locked", "locked"],
  ])("gives %s its own label and icon", (name, icon) => {
    setup(makeProgress(3));
    const button = step(name);
    expect(button.querySelector(`[data-icon="${icon}"]`)).toBeTruthy();
  });

  it("marks only the shown step as current", () => {
    setup(makeProgress(3), undefined, 2);
    expect(step("Challenge 2, finished").getAttribute("aria-current")).toBe(
      "step",
    );
    expect(document.querySelectorAll("[aria-current]")).toHaveLength(1);
  });

  it("keeps a locked step reachable but does nothing with it", async () => {
    const { user, onSelect } = setup(makeProgress(1), undefined, 2);
    const locked = step("Challenge 5, locked") as HTMLButtonElement;
    expect(locked.disabled).toBe(false);
    expect(locked.getAttribute("aria-disabled")).toBe("true");
    locked.focus();
    expect(document.activeElement).toBe(locked);
    await user.keyboard("{Enter}");
    await user.click(locked);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("shows the current challenge when a locked one is asked for", () => {
    const { onSelect } = setup(makeProgress(4), undefined, 7);
    expect(screen.getByText("Challenge 5 of 10")).toBeTruthy();
    expect(onSelect).toHaveBeenCalledWith(5);
  });

  it("unlocks the next level when a level's second challenge is finished", () => {
    const view = (finished: number) => (
      <ChallengePanel
        state={{ status: "ready", progress: makeProgress(finished) }}
        saving={false}
        selected={2}
        t={t}
        onSelect={vi.fn()}
        onAnswer={vi.fn()}
        onRetry={vi.fn()}
      />
    );
    const { rerender } = render(view(1));
    expect(screen.getByText("Level 2, locked")).toBeTruthy();
    rerender(view(2));
    expect(screen.getByText("Level 1, complete")).toBeTruthy();
    expect(screen.getByText("Level 2, in progress")).toBeTruthy();
    expect(step("Challenge 3, next to play")).toBeTruthy();
  });

  it("unlocks nothing when a save fails", async () => {
    const { user } = setup(makeProgress(1), undefined, 2);
    await user.click(option("a"));
    await screen.findByRole("alert");
    expect(screen.getByText("Level 2, locked")).toBeTruthy();
    expect(step("Challenge 3, locked")).toBeTruthy();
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
