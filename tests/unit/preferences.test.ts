import { describe, expect, it } from "vitest";
import {
  changedPreferences,
  isPreferenceChanges,
  isPreferences,
  rememberedCurrency,
  sentChoices,
  startingPreferences,
  type Preferences,
} from "../../shared/domain/preferences";
import type { AppState } from "../../shared/storage/model";
import { createInitialState } from "../../shared/storage/seed";

const SAVED: Preferences = {
  workspace: "business",
  currency: "COP",
  language: "es",
};

describe("guards", () => {
  it("accept a full record, and any part of one as changes", () => {
    expect(isPreferences(SAVED)).toBe(true);
    expect(isPreferenceChanges({ currency: "USD" })).toBe(true);
    expect(isPreferences({ currency: "USD" })).toBe(false);
  });

  it.each([
    null,
    "es",
    {},
    { currency: "EUR" },
    { language: null },
    { workspace: "family" },
    { ...SAVED, theme: "dark" },
  ])("refuse %j", (value) => {
    expect(isPreferenceChanges(value)).toBe(false);
    expect(isPreferences(value)).toBe(false);
  });
});

describe("changes", () => {
  it("are only the choices that differ", () => {
    expect(changedPreferences(SAVED, SAVED)).toEqual({});
    expect(changedPreferences(SAVED, { ...SAVED, currency: "USD" })).toEqual({
      currency: "USD",
    });
  });

  it("take the saved values of the fields that were sent", () => {
    const saved = { ...SAVED, workspace: "personal" } as const;
    expect(sentChoices(saved, { language: "es" })).toEqual({ language: "es" });
  });
});

/** A set-up browser that last used Small Business in Spanish. */
function memory(owner?: string): AppState {
  const state = createInitialState("2026-11-23");
  state.hasChosenWorkspace = true;
  state.activeMode = "business";
  state.language = "es";
  state.workspaces.personal.displayCurrency = "COP";
  state.workspaces.business.displayCurrency = "COP";
  state.preferencesOwner = owner;
  return state;
}

const AS_NEW = { workspace: "personal", currency: "USD", language: "en" };

describe("the workspace screen's starting values", () => {
  it.each([
    ["no account's", undefined],
    ["this account's", "ana"],
  ])("come from memory that is %s", (_, owner) => {
    expect(startingPreferences(memory(owner), "ana")).toEqual(SAVED);
    expect(rememberedCurrency(memory(owner), "ana", "personal")).toBe("COP");
  });

  it("start as on a new browser when memory is another account's", () => {
    expect(startingPreferences(memory("sam"), "ana")).toEqual(AS_NEW);
    expect(rememberedCurrency(memory("sam"), "ana", "personal")).toBeNull();
  });

  it("keep a language picked when signed out", () => {
    const state = { ...memory("sam"), signedOutLanguage: "es" as const };
    expect(startingPreferences(state, "ana")).toEqual({
      ...AS_NEW,
      language: "es",
    });
  });

  it("use the base currency on a browser that is not set up", () => {
    const state = createInitialState("2026-11-23");
    expect(startingPreferences(state, "ana")).toEqual(AS_NEW);
    expect(rememberedCurrency(state, "ana", "business")).toBeNull();
  });
});
