import { useCallback, useEffect, useState } from "react";
import type { BusinessSettingsStore } from "../../shared/api/business-settings-store";
import type {
  BusinessData,
  BusinessStore,
} from "../../shared/api/business-store";

export interface BusinessReportSources {
  store: BusinessStore;
  settingsStore: BusinessSettingsStore;
  /** Resolves once every save under way has finished. Must keep its identity. */
  whenSaved: () => Promise<void>;
}

type Outcome =
  | { status: "error" }
  | { status: "ready"; data: BusinessData; companyName: string };

export type BusinessReportState = { status: "loading" } | Outcome;

/**
 * Loads the records and company name together, after pending saves, each time
 * the report opens. A load that finishes after the report has closed is dropped.
 */
export function useBusinessReportData({
  store,
  settingsStore,
  whenSaved,
}: BusinessReportSources): { state: BusinessReportState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      await whenSaved();
      if (!active) return;
      const [data, { settings }] = await Promise.all([
        store.load(),
        settingsStore.load(),
      ]);
      if (active)
        setOutcome({
          status: "ready",
          data,
          companyName: settings.companyName.trim(),
        });
    }
    load().catch(() => active && setOutcome({ status: "error" }));
    return () => {
      active = false;
      setOutcome(null);
    };
  }, [store, settingsStore, whenSaved, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { state: outcome ?? { status: "loading" }, retry };
}
