import { beforeEach, describe, expect, it, vi } from "vitest";
import { goBack, registerCloser, visitPage } from "../../shared/native/back";

const actions = { showPage: vi.fn(), leave: vi.fn() };
let owner = 0;
/** Each test is its own sign-in, so no history carries over. */
const next = () => `sign-in-${(owner += 1)}:personal`;

beforeEach(() => vi.clearAllMocks());

describe("Back", () => {
  it("closes the newest dialog or menu before leaving the page", () => {
    const current = next();
    visitPage("dashboard", current);
    visitPage("loans", current);
    const menu = vi.fn();
    const dialog = vi.fn();
    const closeMenu = registerCloser(menu);
    const closeDialog = registerCloser(dialog);

    goBack(actions);
    expect(dialog).toHaveBeenCalledOnce();
    expect(menu).not.toHaveBeenCalled();
    closeDialog();
    goBack(actions);
    expect(menu).toHaveBeenCalledOnce();
    expect(actions.showPage).not.toHaveBeenCalled();
    closeMenu();
  });

  it("then goes to the previous page, then leaves", () => {
    const current = next();
    visitPage("dashboard", current);
    visitPage("loans", current);
    visitPage("loans", current);
    visitPage("calendar", current);

    goBack(actions);
    goBack(actions);
    expect(actions.showPage.mock.calls).toEqual([["loans"], ["dashboard"]]);
    expect(actions.leave).not.toHaveBeenCalled();
    goBack(actions);
    expect(actions.leave).toHaveBeenCalledOnce();
  });

  it.each(["signed-out", "sign-in-again:business"])(
    "forgets earlier pages once the owner is %s",
    (other) => {
      const current = next();
      visitPage("dashboard", current);
      visitPage("settings", current);
      visitPage("dashboard", other);

      goBack(actions);
      expect(actions.showPage).not.toHaveBeenCalled();
      expect(actions.leave).toHaveBeenCalledOnce();
    },
  );
});
