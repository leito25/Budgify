// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  PreferenceChanges,
  Preferences,
} from "../../shared/domain/preferences";
import { translate } from "../../shared/i18n";
import { WorkspacePreferencesSection } from "../../src/settings/WorkspacePreferencesSection";

afterEach(cleanup);

const IN_USE: Preferences = {
  workspace: "business",
  currency: "COP",
  language: "en",
};

function open(
  onSave: (changes: PreferenceChanges) => Promise<void> = async () => {},
  saving = false,
) {
  const save = vi.fn(onSave);
  const section = (inUse: Preferences) => (
    <WorkspacePreferencesSection
      inUse={inUse}
      saving={saving}
      onSave={save}
      t={(key) => translate("en", key)}
    />
  );
  const { rerender } = render(section(IN_USE));
  return { save, rerender: (inUse: Preferences) => rerender(section(inUse)) };
}

const field = (label: string) =>
  screen.getByLabelText(label) as HTMLSelectElement;

function change(label: string, value: string) {
  fireEvent.change(field(label), { target: { value } });
}

const submit = () => fireEvent.submit(screen.getByRole("form"));

describe("workspace preferences section", () => {
  it("shows the choices in use and follows them", () => {
    const view = open();
    expect(field("Workspace").value).toBe("business");
    expect(field("Currency").value).toBe("COP");
    expect(field("Language").value).toBe("en");
    view.rerender({ ...IN_USE, currency: "USD" });
    expect(field("Currency").value).toBe("USD");
  });

  it("sends only what was changed, and nothing when nothing was", () => {
    const view = open();
    submit();
    expect(view.save).not.toHaveBeenCalled();
    change("Language", "es");
    // Changed elsewhere and not touched here, so not sent back.
    view.rerender({ ...IN_USE, currency: "USD" });
    submit();
    expect(view.save).toHaveBeenCalledWith({ language: "es" });
  });

  it("forgets an edit that was put back, so it follows later changes", () => {
    const view = open();
    change("Currency", "USD");
    change("Currency", "COP");
    view.rerender({ ...IN_USE, currency: "USD" });
    expect(field("Currency").value).toBe("USD");
    submit();
    expect(view.save).not.toHaveBeenCalled();
  });

  it("drops an edit once that choice changes elsewhere", () => {
    const view = open();
    change("Currency", "USD");
    view.rerender({ ...IN_USE, currency: "USD" });
    view.rerender(IN_USE);
    expect(field("Currency").value).toBe("COP");
    submit();
    expect(view.save).not.toHaveBeenCalled();
  });

  it("disables its controls while saving", () => {
    open(undefined, true);
    expect(field("Workspace").disabled).toBe(true);
    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("says a save failed and keeps the selection", async () => {
    open(() => Promise.reject(new Error("down")));
    change("Workspace", "personal");
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Your preferences could not be saved",
    );
    expect(field("Workspace").value).toBe("personal");
  });
});
