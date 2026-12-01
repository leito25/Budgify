import type { Language } from "../i18n";
import { localeFor } from "../i18n";
import type { AppState } from "../storage/model";
import { getCachedExchangeRate } from "./exchange-rates";
import {
  convertMinorUnits,
  decimalPlaces,
  formatMoney,
  toMinorUnits,
} from "./money";
import type { Currency, Workspace } from "./types";

export function amountFromMinor(
  amountMinor: number,
  currency: Currency,
): string {
  return (amountMinor / 10 ** decimalPlaces(currency)).toFixed(
    decimalPlaces(currency),
  );
}

export function exchangeRateFor(
  state: AppState,
  workspace: Workspace,
): number | null {
  return getCachedExchangeRate(
    state.exchangeRateCache,
    workspace.baseCurrency,
    workspace.displayCurrency,
  );
}

export function formatDisplayMoney(
  amountMinor: number,
  state: AppState,
  workspace: Workspace,
  locale: string,
): string {
  const rate = exchangeRateFor(state, workspace);
  if (workspace.baseCurrency === workspace.displayCurrency || rate === null) {
    return formatMoney(amountMinor, workspace.baseCurrency, locale);
  }
  return formatMoney(
    convertMinorUnits(
      amountMinor,
      workspace.baseCurrency,
      workspace.displayCurrency,
      rate,
    ),
    workspace.displayCurrency,
    locale,
  );
}

export function editorCurrency(state: AppState, workspace: Workspace) {
  const rate = exchangeRateFor(state, workspace);
  return {
    base: workspace.baseCurrency,
    currency:
      rate === null ? workspace.baseCurrency : workspace.displayCurrency,
    rate: rate ?? 1,
  };
}

export type EditorCurrency = ReturnType<typeof editorCurrency>;

export function editorAmount(
  amountMinor: number,
  conversion: EditorCurrency,
): string {
  return amountFromMinor(
    convertMinorUnits(
      amountMinor,
      conversion.base,
      conversion.currency,
      conversion.rate,
    ),
    conversion.currency,
  );
}

export function formatEditorMoney(
  amountMinor: number,
  conversion: EditorCurrency,
  language: Language,
): string {
  return formatMoney(
    convertMinorUnits(
      amountMinor,
      conversion.base,
      conversion.currency,
      conversion.rate,
    ),
    conversion.currency,
    localeFor(language, conversion.currency),
  );
}

export function minorUnitsFromEditorInput(
  value: string,
  conversion: EditorCurrency,
): number {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 0;
  return convertMinorUnits(
    toMinorUnits(amount, conversion.currency),
    conversion.currency,
    conversion.base,
    1 / conversion.rate,
  );
}
