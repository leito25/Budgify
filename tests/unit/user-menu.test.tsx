// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { translate } from "../../shared/i18n";
import { UserMenu, initialsFor } from "../../shared/components/UserMenu";
import type { Theme } from "../../shared/storage/model";

afterEach(cleanup);

const t = (key: Parameters<typeof translate>[1]) => translate("en", key);
const ana = { id: "1", email: "ana@budgify.ng", name: "Ana Test" };

function setup(
  theme: Theme = "light",
  user: { id: string; email: string; name: string | null } = ana,
  savedName: string | null = null,
  withBusinessSettings = false,
) {
  const onTheme = vi.fn();
  const onSignOut = vi.fn();
  const onSettings = vi.fn();
  const onBusinessSettings = vi.fn();
  render(
    <UserMenu
      user={user}
      savedName={savedName}
      theme={theme}
      onTheme={onTheme}
      onSettings={onSettings}
      onSignOut={onSignOut}
      onBusinessSettings={withBusinessSettings ? onBusinessSettings : undefined}
      t={t}
    />,
  );
  const button = screen.getByRole("button", { name: "Account menu" });
  return {
    button,
    onTheme,
    onSignOut,
    onSettings,
    onBusinessSettings,
    user: userEvent.setup(),
  };
}

describe("initials", () => {
  it("come from the name, or from the email when there is no name", () => {
    expect(initialsFor(ana)).toBe("AT");
    expect(initialsFor({ ...ana, name: "marta" })).toBe("M");
    expect(initialsFor({ ...ana, name: "  carlos  de la  cruz " })).toBe("CD");
    expect(initialsFor({ ...ana, name: null })).toBe("A");
    expect(initialsFor({ ...ana, name: null, email: "sam.lee@x.ng" })).toBe(
      "SL",
    );
    expect(initialsFor({ ...ana, name: null, email: "@x.ng" })).toBe("?");
  });

  it("are shown on the button", () => {
    const { button } = setup();
    expect(button.querySelector("[aria-hidden]")?.textContent).toBe("AT");
  });
});

describe("user menu", () => {
  it("opens with Enter and with Space", async () => {
    for (const key of ["{Enter}", " "]) {
      const { button, user } = setup();
      button.focus();
      await user.keyboard(key);
      expect(screen.getByRole("menu")).toBeTruthy();
      expect(button.getAttribute("aria-expanded")).toBe("true");
      cleanup();
    }
  });

  it("closes with Escape and returns focus to the initials", async () => {
    const { button, user } = setup();
    button.focus();
    await user.keyboard("{Enter}");
    expect(document.activeElement).not.toBe(button);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("offers Light, Dark and System and marks the current one", async () => {
    const { button, user } = setup("system");
    await user.click(button);
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent?.replace("✓", ""))).toEqual([
      "Light",
      "Dark",
      "System",
    ]);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual([
      "false",
      "false",
      "true",
    ]);
    expect(document.activeElement).toBe(items[2]);
  });

  it("chooses a theme with the keyboard", async () => {
    const { button, onTheme, user } = setup("light");
    button.focus();
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(onTheme).toHaveBeenCalledWith("dark");
  });

  it("moves between items with the arrows, wrapping at each end", async () => {
    const { button, user } = setup("light");
    await user.click(button);
    const items = [
      ...screen.getAllByRole("menuitemradio"),
      ...screen.getAllByRole("menuitem"),
    ];
    expect(items).toHaveLength(5);
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(items[4]);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(items[0]);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(items[4]);
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(items[0]);
  });

  it("signs out and closes", async () => {
    const { button, onSignOut, user } = setup();
    await user.click(button);
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("lists Settings before Sign out", async () => {
    const { button, user } = setup();
    await user.click(button);
    const names = screen
      .getAllByRole("menuitem")
      .map((item) => item.textContent);
    expect(names).toEqual(["Settings", "Sign out"]);
  });

  it("opens Settings with Enter and with Space, and closes", async () => {
    for (const key of ["{Enter}", " "]) {
      const { button, onSettings, user } = setup();
      button.focus();
      await user.keyboard("{Enter}");
      screen.getByRole("menuitem", { name: "Settings" }).focus();
      await user.keyboard(key);
      expect(onSettings).toHaveBeenCalledOnce();
      expect(screen.queryByRole("menu")).toBeNull();
      cleanup();
    }
  });

  it("returns focus to the initials when Escape closes the menu", async () => {
    const { button, user } = setup();
    await user.click(button);
    screen.getByRole("menuitem", { name: "Settings" }).focus();
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button);
  });

  it("takes the initials from the saved name first", () => {
    const { button } = setup("light", ana, "Marta Ruiz");
    expect(button.querySelector("[aria-hidden]")?.textContent).toBe("MR");
  });

  it("falls back to the sign-in name, then to the email", () => {
    const blank = setup("light", ana, "  ");
    expect(blank.button.querySelector("[aria-hidden]")?.textContent).toBe("AT");
    cleanup();
    const email = setup("light", { ...ana, name: null }, null);
    expect(email.button.querySelector("[aria-hidden]")?.textContent).toBe("A");
  });

  it("closes when you click elsewhere", async () => {
    const { button, user } = setup();
    await user.click(button);
    await user.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("user menu Business settings item", () => {
  it("is absent without onBusinessSettings and present with it, between Settings and Sign out", async () => {
    const without = setup();
    await without.user.click(without.button);
    expect(
      screen.queryByRole("menuitem", { name: "Business settings" }),
    ).toBeNull();
    cleanup();

    const { button, user } = setup("light", ana, null, true);
    await user.click(button);
    const names = screen
      .getAllByRole("menuitem")
      .map((item) => item.textContent);
    expect(names).toEqual(["Settings", "Business settings", "Sign out"]);
  });

  it("is reached with the arrow keys", async () => {
    const { button, user } = setup("light", ana, null, true);
    await user.click(button);
    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Business settings" }),
    );
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Sign out" }),
    );
  });

  it.each([["{Enter}"], [" "]])(
    "opens business settings with %j",
    async (key) => {
      const { button, onBusinessSettings, onSettings, user } = setup(
        "light",
        ana,
        null,
        true,
      );
      await user.click(button);
      screen.getByRole("menuitem", { name: "Business settings" }).focus();
      await user.keyboard(key);
      expect(onBusinessSettings).toHaveBeenCalledOnce();
      expect(onSettings).not.toHaveBeenCalled();
      expect(screen.queryByRole("menu")).toBeNull();
    },
  );

  it("opens business settings with a click and closes the menu", async () => {
    const { button, onBusinessSettings, user } = setup(
      "light",
      ana,
      null,
      true,
    );
    await user.click(button);
    await user.click(
      screen.getByRole("menuitem", { name: "Business settings" }),
    );
    expect(onBusinessSettings).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
