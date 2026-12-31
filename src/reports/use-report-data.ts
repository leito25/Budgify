import { useCallback, useEffect, useState } from "react";
import type { BusinessSettingsStore } from "../../shared/api/business-settings-store";
import type { RecordsData, RecordsStore } from "../../shared/api/records-store";

export interface ReportSources {
  store: RecordsStore;
  /** The company's name, in Small Business only. */
  settingsStore: BusinessSettingsStore | null;
  /** Resolves once every save under way has finished. Must keep its identity. */
  whenSaved: () => Promise<void>;
}

type Outcome =
  | { status: "error" }
  | { status: "ready"; data: RecordsData; companyName: string };

export type ReportState = { status: "loading" } | Outcome;

/**
 * Loads the records and company name together, after pending saves, each time
 * the report opens. A load that finishes after the report has closed is dropped.
 */
export function useReportData({
  store,
  settingsStore,
  whenSaved,
}: ReportSources): { state: ReportState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      await whenSaved();
      if (!active) return;
      const [data, business] = await Promise.all([
        store.load(),
        settingsStore?.load(),
      ]);
      if (active)
        setOutcome({
          status: "ready",
          data,
          companyName: business?.settings.companyName.trim() ?? "",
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
