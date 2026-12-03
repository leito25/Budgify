import { useCallback, useEffect, useState } from "react";
import type {
  BusinessSettingsData,
  BusinessSettingsStore,
} from "../../shared/api/business-settings-store";

export type BusinessSettingsLoad =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: BusinessSettingsData };

type Outcome =
  { status: "error" } | { status: "ready"; data: BusinessSettingsData };

/** Loads the settings fresh each time the page opens, and again on a retry. */
export function useBusinessSettings(store: BusinessSettingsStore): {
  load: BusinessSettingsLoad;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  useEffect(() => {
    let active = true;
    store
      .load()
      .then((data) => active && setOutcome({ status: "ready", data }))
      .catch(() => active && setOutcome({ status: "error" }));
    return () => {
      active = false;
      setOutcome(null);
    };
  }, [store, attempt]);

  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { load: outcome ?? { status: "loading" }, retry };
}
