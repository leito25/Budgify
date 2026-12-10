import { useEffect } from "react";
import { cacheExchangeRate, fetchExchangeRate } from "../domain/exchange-rates";
import type { Currency } from "../domain/types";
import { errorText } from "../errors";
import type { AppState } from "../storage/model";

/** `save` and `onError` must be stable, and drop work from an earlier sign-in. */
export function useLiveExchangeRate(
  baseCurrency: Currency | null,
  displayCurrency: Currency | null,
  save: (update: (current: AppState) => AppState) => Promise<unknown>,
  onError: (message: string) => void,
): void {
  useEffect(() => {
    if (!baseCurrency || !displayCurrency) return;
    if (baseCurrency === displayCurrency) return;
    let active = true;
    void fetchExchangeRate(baseCurrency, displayCurrency).then((rate) => {
      if (!active || rate === null) return;
      void save((current) => ({
        ...current,
        exchangeRateCache: cacheExchangeRate(
          current.exchangeRateCache,
          baseCurrency,
          displayCurrency,
          rate,
        ),
      })).catch((caught: unknown) => onError(errorText(caught)));
    });
    return () => {
      active = false;
    };
  }, [baseCurrency, displayCurrency, save, onError]);
}
