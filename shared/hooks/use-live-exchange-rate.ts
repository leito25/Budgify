import { useEffect } from "react";
import { cacheExchangeRate, fetchExchangeRate } from "../domain/exchange-rates";
import type { Currency } from "../domain/types";
import type { AppState } from "../storage/model";
import type { StorageRepository } from "../storage/repository";

export function useLiveExchangeRate(
  repository: StorageRepository | null,
  baseCurrency: Currency | null,
  displayCurrency: Currency | null,
  setState: (next: AppState) => void,
  setError: (message: string) => void,
): void {
  useEffect(() => {
    if (!repository || !baseCurrency || !displayCurrency) return;
    if (baseCurrency === displayCurrency) return;
    let active = true;
    void fetchExchangeRate(baseCurrency, displayCurrency).then((rate) => {
      if (!active || rate === null) return;
      void repository
        .update((current) => ({
          ...current,
          exchangeRateCache: cacheExchangeRate(
            current.exchangeRateCache,
            baseCurrency,
            displayCurrency,
            rate,
          ),
        }))
        .then(setState)
        .catch((caught) =>
          setError(caught instanceof Error ? caught.message : String(caught)),
        );
    });
    return () => {
      active = false;
    };
  }, [repository, baseCurrency, displayCurrency, setState, setError]);
}
