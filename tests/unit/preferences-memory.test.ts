import { describe, expect, it } from "vitest";
import type { Preferences } from "../../shared/domain/preferences";
import { rememberPreferences } from "../../shared/storage/preferences-memory";
import { createInitialState } from "../../shared/storage/seed";

const REMEMBERING = { owner: "ana", today: "2026-11-23" };

function fresh() {
  return { ...createInitialState("2026-11-23"), theme: "dark" as const };
}

describe("remembering saved choices", () => {
  it.each([
    ["COP", "CO"],
    ["USD", "US"],
  ] as const)("sets up a new browser from %s", (currency, region) => {
    const saved: Preferences = {
      workspace: "business",
      currency,
      language: "es",
    };
    const state = rememberPreferences(fresh(), saved, REMEMBERING);
    expect(state).toMatchObject({
      hasChosenWorkspace: true,
      activeMode: "business",
      language: "es",
      theme: "dark",
      preferencesOwner: "ana",
    });
    expect(state.workspaces.personal).toMatchObject({
      region,
      baseCurrency: currency,
      displayCurrency: currency,
    });
    expect(state.workspaces.business.displayCurrency).toBe(currency);
  });

  it("takes the region chosen on the workspace screen", () => {
    const state = rememberPreferences(
      fresh(),
      { currency: "COP" },
      { ...REMEMBERING, region: "US" },
    );
    expect(state.workspaces.personal.region).toBe("US");
  });

  it("keeps a set-up browser's region, records and theme", () => {
    const before = { ...fresh(), hasChosenWorkspace: true };
    before.workspaces.personal.income = [];
    const state = rememberPreferences(
      { ...before, signedOutLanguage: "es" },
      { workspace: "personal", currency: "COP", language: "en" },
      REMEMBERING,
    );
    expect(state.theme).toBe("dark");
    expect(state.signedOutLanguage).toBeUndefined();
    expect(state.workspaces.personal).toEqual({
      ...before.workspaces.personal,
      displayCurrency: "COP",
    });
  });

  it("changes only the choices given", () => {
    const before = { ...fresh(), hasChosenWorkspace: true };
    const state = rememberPreferences(before, { language: "es" }, REMEMBERING);
    expect(state).toEqual({
      ...before,
      language: "es",
      preferencesOwner: "ana",
    });
  });
});
