import type { Language } from "../i18n";
import type { AppState } from "../storage/model";
import type { Currency, WorkspaceMode } from "./types";

export const WORKSPACE_CHOICES: readonly WorkspaceMode[] = [
  "personal",
  "business",
];
export const CURRENCY_CHOICES: readonly Currency[] = ["COP", "USD"];
export const LANGUAGE_CHOICES: readonly Language[] = ["en", "es"];

/** The choices saved with an account. */
export interface Preferences {
  workspace: WorkspaceMode;
  currency: Currency;
  language: Language;
}

export type PreferenceChanges = Partial<Preferences>;

const ALLOWED: Record<keyof Preferences, readonly string[]> = {
  workspace: WORKSPACE_CHOICES,
  currency: CURRENCY_CHOICES,
  language: LANGUAGE_CHOICES,
};
const FIELDS = Object.keys(ALLOWED) as (keyof Preferences)[];

/** Only known fields with listed values, and at least one of them. */
export function isPreferenceChanges(
  value: unknown,
): value is PreferenceChanges {
  if (typeof value !== "object" || value === null) return false;
  const entries = Object.entries(value);
  return (
    entries.length > 0 &&
    entries.every(([field, choice]) =>
      ALLOWED[field as keyof Preferences]?.includes(choice as string),
    )
  );
}

export function isPreferences(value: unknown): value is Preferences {
  return isPreferenceChanges(value) && FIELDS.every((field) => field in value);
}

/** The choices in `to` that differ from `from`. */
export function changedPreferences(
  from: Preferences,
  to: Preferences,
): PreferenceChanges {
  return Object.fromEntries(
    FIELDS.filter((field) => from[field] !== to[field]).map((field) => [
      field,
      to[field],
    ]),
  );
}

/** The values `saved` has for the fields that were sent. */
export function sentChoices(
  saved: Preferences,
  sent: PreferenceChanges,
): PreferenceChanges {
  return Object.fromEntries(
    FIELDS.filter((field) => field in sent).map((field) => [
      field,
      saved[field],
    ]),
  );
}

/** Browser memory can be offered only to the account it came from, or if from none. */
function mayOffer(state: AppState, personId: string): boolean {
  return (
    state.preferencesOwner === undefined || state.preferencesOwner === personId
  );
}

/** The currency this browser remembers for a workspace, if this person may see it. */
export function rememberedCurrency(
  state: AppState,
  personId: string,
  mode: WorkspaceMode,
): Currency | null {
  if (!state.hasChosenWorkspace || !mayOffer(state, personId)) return null;
  return state.workspaces[mode].displayCurrency;
}

/** What the workspace screen starts with. */
export function startingPreferences(
  state: AppState,
  personId: string,
): Preferences {
  if (!mayOffer(state, personId))
    return {
      workspace: "personal",
      currency: "USD",
      language: state.signedOutLanguage ?? "en",
    };
  const workspace = state.activeMode;
  return {
    workspace,
    currency:
      rememberedCurrency(state, personId, workspace) ??
      state.workspaces[workspace].baseCurrency,
    language: state.language,
  };
}
