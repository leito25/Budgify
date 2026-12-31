import type {
  Currency,
  Region,
  Workspace,
  WorkspaceMode,
} from "../domain/types";
import { CURRENT_SCHEMA_VERSION, type AppState } from "./model";

/** Records live on the server, so a new browser starts with none. */
function createWorkspace(
  mode: WorkspaceMode,
  region: Region,
  baseCurrency: Currency,
  displayCurrency: Currency,
): Workspace {
  return {
    mode,
    region,
    baseCurrency,
    displayCurrency,
    membershipUpgraded: false,
    loans: [],
    payments: [],
    income: [],
  };
}

function currencyForMode(
  mode: WorkspaceMode,
  regions: Partial<Record<WorkspaceMode, Region>>,
  currencies: Partial<Record<WorkspaceMode, Currency>>,
): Currency {
  if (currencies[mode]) return currencies[mode] as Currency;
  return (regions[mode] ?? (mode === "personal" ? "US" : "CO")) === "CO"
    ? "COP"
    : "USD";
}

export function createInitialState(
  regions: Partial<Record<WorkspaceMode, Region>> = {},
  currencies: Partial<Record<WorkspaceMode, Currency>> = {},
): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    hasChosenWorkspace: false,
    activeMode: "personal",
    language: "en",
    theme: "light",
    workspaces: {
      personal: createWorkspace(
        "personal",
        regions.personal ?? "US",
        currencyForMode("personal", regions, currencies),
        currencyForMode("personal", regions, currencies),
      ),
      business: createWorkspace(
        "business",
        regions.business ?? "CO",
        currencyForMode("business", regions, currencies),
        currencyForMode("business", regions, currencies),
      ),
    },
    exchangeRateCache: {},
  };
}
