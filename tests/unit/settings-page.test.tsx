// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfileRefusedError } from "../../shared/api/profile-store";
import type {
  HistoryHandle,
  ProfileHandle,
} from "../../shared/api/use-profile";
import {
  trimProfile,
  type HistoryEntry,
  type Profile,
} from "../../shared/domain/profile";
import { translate, type Language } from "../../shared/i18n";
import { SettingsPage } from "../../src/settings/SettingsPage";

afterEach(cleanup);

const SAVED: Profile = {
  name: "Ana Torres",
  address: "Calle 10 #5-20\nMedellín",
  email: "ana.torres@budgify.ng",
  phone: "+57 (000) 000-0000",
  updatedAt: "2026-11-02T09:10:00+00:00",
};

function profileHandle(overrides: Partial<ProfileHandle> = {}): ProfileHandle {
  return {
    loaded: true,
    failed: false,
    profile: SAVED,
    revision: 0,
    save: vi.fn((values) =>
      Promise.resolve({
        ...trimProfile(values),
        updatedAt: "2026-11-23T12:00:00+00:00",
      }),
    ),
    reload: vi.fn(),
    ...overrides,
  };
}

function historyHandle(overrides: Partial<HistoryHandle> = {}): HistoryHandle {
  return {
    entries: [],
    total: 0,
    status: "ready",
    loadingMore: false,
    hasMore: false,
    showMore: vi.fn(),
    ...overrides,
  };
}

function entry(
  id: number,
  changedAt: string,
  changes: HistoryEntry["changes"],
): HistoryEntry {
  return { id, changedAt, changes };
}

function setup(
  profile = profileHandle(),
  history = historyHandle(),
  language: Language = "en",
) {
  render(
    <SettingsPage
      profile={profile}
      history={history}
      language={language}
      t={(key) => translate(language, key)}
      timeZone="UTC"
    />,
  );
  return { profile, history, user: userEvent.setup() };
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe("settings page", () => {
  it("has four labelled fields and one Save button", () => {
    setup();
    expect(field("Name").value).toBe("Ana Torres");
    expect(field("Address").value).toBe("Calle 10 #5-20\nMedellín");
    expect(field("Address").tagName).toBe("TEXTAREA");
    expect(field("Email").value).toBe("ana.torres@budgify.ng");
    expect(field("Phone").value).toBe("+57 (000) 000-0000");
    expect(screen.getAllByRole("button", { name: "Save" })).toHaveLength(1);
  });

  it("shows the last update in the chosen time zone, or says not saved yet", () => {
    setup();
    expect(
      screen.getByText("Last updated:").parentElement?.textContent,
    ).toMatch(/Nov 2, 2026.*9:10/);
    cleanup();
    setup(profileHandle({ profile: { ...SAVED, updatedAt: null } }));
    expect(screen.getByText("Not saved yet")).toBeTruthy();
  });

  it("focuses the Name field when there is no name yet", () => {
    setup(profileHandle({ profile: { ...SAVED, name: "", updatedAt: null } }));
    expect(document.activeElement).toBe(field("Name"));
  });

  it("leaves focus alone when a name is saved", () => {
    setup();
    expect(document.activeElement).not.toBe(field("Name"));
  });

  it("refuses a missing name in text and focuses the field, saving nothing", async () => {
    const { profile, user } = setup();
    await user.clear(field("Name"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Name is required.",
    );
    expect(document.activeElement).toBe(field("Name"));
    expect(field("Name").getAttribute("aria-invalid")).toBe("true");
    expect(profile.save).not.toHaveBeenCalled();
  });

  it("shows every refused field and focuses the first one", async () => {
    const { profile, user } = setup();
    await user.clear(field("Email"));
    await user.type(field("Email"), "nope");
    await user.clear(field("Phone"));
    await user.type(field("Phone"), "12");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const messages = screen
      .getAllByRole("alert")
      .map((item) => item.textContent);
    expect(messages).toEqual([
      "Email must look like name@example.com.",
      "Phone needs at least 7 digits.",
    ]);
    expect(document.activeElement).toBe(field("Email"));
    expect(profile.save).not.toHaveBeenCalled();
  });

  it("puts the limit into the message", async () => {
    const { user } = setup();
    await user.clear(field("Name"));
    await user.click(field("Name"));
    await user.paste("a".repeat(101));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Name must be at most 100 characters.",
    );
  });

  it("saves the typed values and confirms", async () => {
    const { profile, user } = setup();
    await user.clear(field("Name"));
    await user.type(field("Name"), "  Bea Cruz ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Settings saved.")).toBeTruthy();
    expect(profile.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: "  Bea Cruz " }),
    );
    expect(field("Name").value).toBe("Bea Cruz");
  });

  it("disables Save while saving", async () => {
    let finish!: (value: Profile) => void;
    const save = vi.fn(
      () =>
        new Promise<Profile>((done) => {
          finish = done;
        }),
    );
    const { user } = setup(profileHandle({ save }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    const saving = screen.getByRole("button", { name: "Saving…" });
    expect((saving as HTMLButtonElement).disabled).toBe(true);
    finish(SAVED);
    expect(
      (
        (await screen.findByRole("button", {
          name: "Save",
        })) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it("shows the server's field messages and keeps what was typed", async () => {
    const save = vi.fn(() =>
      Promise.reject(new ProfileRefusedError({ phone: "phone.invalid" })),
    );
    const { user } = setup(profileHandle({ save }));
    await user.clear(field("Phone"));
    await user.type(field("Phone"), "555-CALL");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Phone may only have",
    );
    expect(document.activeElement).toBe(field("Phone"));
    expect(field("Phone").value).toBe("555-CALL");
  });

  it("reports a failed save and keeps the typed values", async () => {
    const save = vi.fn(() => Promise.reject(new Error("down")));
    const { user } = setup(profileHandle({ save }));
    await user.clear(field("Name"));
    await user.type(field("Name"), "Bea");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The settings could not be saved. What you typed is still here.",
    );
    expect(field("Name").value).toBe("Bea");
  });

  it("does not claim a save that was dropped", async () => {
    const save = vi.fn(() => Promise.resolve(null));
    const { user } = setup(profileHandle({ save }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalled();
    expect(screen.queryByText("Settings saved.")).toBeNull();
  });

  it("shows loading, then a retry when the load failed", async () => {
    const reload = vi.fn();
    setup(
      profileHandle({ loaded: false, failed: false, profile: null, reload }),
    );
    expect(screen.getByRole("status").textContent).toBe(
      "Loading your settings…",
    );
    cleanup();
    const { user } = setup(
      profileHandle({ loaded: false, failed: true, profile: null, reload }),
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "could not be loaded",
    );
    expect(screen.queryByLabelText("Name")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("history", () => {
  it("lists entries in the order given, with the changed fields only", () => {
    setup(
      profileHandle(),
      historyHandle({
        entries: [
          entry(2, "2026-11-02T09:10:00+00:00", {
            address: { from: "Old street", to: "New street" },
          }),
          entry(1, "2026-10-05T15:30:00+00:00", {
            name: { from: "", to: "Ana Torres" },
            phone: { from: "", to: "+57 (000) 000-0000" },
          }),
        ],
        total: 2,
      }),
    );
    const items = screen
      .getAllByRole("listitem")
      .filter((item) => item.classList.contains("history-entry"));
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Nov 2, 2026");
    expect(items[0].textContent).toContain("Address");
    expect(items[0].textContent).not.toContain("Name");
    expect(items[1].textContent).toContain("Oct 5, 2026");
    expect(within(items[1]).getAllByText("blank")).toHaveLength(2);
  });

  it("says when there are no changes yet", () => {
    setup();
    expect(screen.getByText("No changes yet.")).toBeTruthy();
  });

  it("shows older entries on request", async () => {
    const showMore = vi.fn();
    const { user } = setup(
      profileHandle(),
      historyHandle({
        entries: [
          entry(2, "2026-11-02T09:10:00+00:00", {
            name: { from: "a", to: "b" },
          }),
        ],
        total: 3,
        hasMore: true,
        showMore,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Show more" }));
    expect(showMore).toHaveBeenCalledOnce();
  });

  it("has no Show more when everything is shown", () => {
    setup();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("reports a history that could not be loaded, and a pending one", () => {
    setup(profileHandle(), historyHandle({ status: "error" }));
    expect(screen.getByRole("alert").textContent).toBe(
      "The history could not be loaded.",
    );
    cleanup();
    setup(profileHandle(), historyHandle({ status: "loading" }));
    expect(screen.getByRole("status").textContent).toBe(
      "Loading your settings…",
    );
  });
});

describe("in Spanish", () => {
  it("translates the page, the messages and the dates", async () => {
    const { user } = setup(
      profileHandle(),
      historyHandle({
        entries: [
          entry(1, "2026-11-02T09:10:00+00:00", {
            name: { from: "", to: "Ana" },
          }),
        ],
        total: 1,
      }),
      "es",
    );
    expect(screen.getByRole("heading", { name: "Configuración" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Historial" })).toBeTruthy();
    expect(screen.getByText("vacío")).toBeTruthy();
    expect(screen.getByText("Última actualización:")).toBeTruthy();
    expect(screen.getAllByText(/2\/11\/2026/)).toHaveLength(2);
    await user.clear(screen.getByLabelText("Nombre"));
    await user.click(screen.getByRole("button", { name: "Guardar" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "El nombre es obligatorio.",
    );
  });
});
