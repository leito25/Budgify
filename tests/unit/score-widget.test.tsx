// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "../../shared/i18n";
import type { ChallengeState } from "../../shared/api/use-challenge-progress";
import { ScoreWidget } from "../../src/quest/ScoreWidget";
import { makeProgress } from "../fixtures/challenges";

afterEach(cleanup);

const t = (key: Parameters<typeof translate>[1]) => translate("en", key);

function setup(state: ChallengeState) {
  const onOpen = vi.fn();
  render(<ScoreWidget state={state} t={t} onOpen={onOpen} onRetry={vi.fn()} />);
  return { onOpen, user: userEvent.setup() };
}

describe("score widget", () => {
  it.each([
    [0, "Start the challenges"],
    [1, "Continue the challenges"],
    [9, "Continue the challenges"],
    [10, "Review the challenges"],
  ])("with %i finished the call to action reads %s", (finished, label) => {
    setup({ status: "ready", progress: makeProgress(finished) });
    expect(screen.getByRole("button", { name: label })).toBeTruthy();
    expect(screen.getAllByText(`${finished}/10`).length).toBeGreaterThan(0);
  });

  it("shows the bar with its ends and count", () => {
    setup({ status: "ready", progress: makeProgress(4) });
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("4");
    expect(screen.getByText("Crisis")).toBeTruthy();
    expect(screen.getByText("Success")).toBeTruthy();
  });

  it("opens the Quest tab at the next unfinished challenge", async () => {
    const { user, onOpen } = setup({
      status: "ready",
      progress: makeProgress(3),
    });
    await user.click(screen.getByRole("button", { name: /Continue/ }));
    expect(onOpen).toHaveBeenCalledWith(4);
  });

  it("opens challenge 1 when all are finished", async () => {
    const { user, onOpen } = setup({
      status: "ready",
      progress: makeProgress(10),
    });
    await user.click(screen.getByRole("button", { name: /Review/ }));
    expect(onOpen).toHaveBeenCalledWith(1);
  });

  it("shows no score before progress has loaded", () => {
    setup({ status: "loading" });
    expect(screen.queryByText(/\/10/)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
