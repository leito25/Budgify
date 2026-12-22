import type { PreferenceChanges } from "../domain/preferences";
import type { Currency, Region } from "../domain/types";
import { withChoices } from "../domain/workspace-updates";
import type { AppState } from "./model";
import { createInitialState } from "./seed";

export interface Remembering {
  owner: string;
  today: string;
  /** Chosen on the workspace screen; otherwise it follows the currency. */
  region?: Region;
}

/** A browser that is not set up yet gets sample data in the saved currency. */
function setUp(
  state: AppState,
  currency: Currency,
  { today, region = currency === "COP" ? "CO" : "US" }: Remembering,
): AppState {
  if (state.hasChosenWorkspace) return state;
  const seeded = createInitialState(
    today,
    { personal: region, business: region },
    { personal: currency, business: currency },
  );
  return {
    ...seeded,
    hasChosenWorkspace: true,
    language: state.language,
    theme: state.theme,
  };
}

/** The browser's copy of an account's saved choices. */
export function rememberPreferences(
  state: AppState,
  choices: PreferenceChanges,
  remembering: Remembering,
): AppState {
  const ready = choices.currency
    ? setUp(state, choices.currency, remembering)
    : state;
  const next = withChoices(ready, choices);
  delete next.signedOutLanguage;
  return { ...next, preferencesOwner: remembering.owner };
}
