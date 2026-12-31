import { useCallback, useEffect, useRef, useState } from "react";
import type { WorkspaceMode } from "../domain/types";
import type { AppState } from "../storage/model";
import type { RecordsData, RecordsStore } from "./records-store";

export type RecordsDataState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; data: RecordsData };

/** An answer, and the store it came from, so another store never shows it. */
type Outcome = { store: RecordsStore } & (
  { status: "error" } | { status: "ready"; data: RecordsData }
);

export interface RecordsDataHandle {
  state: RecordsDataState;
  reload: () => void;
  /** Loads again behind the shown records, and keeps them if that fails. */
  refresh: () => void;
  /** Applies a change to the loaded records, after the server has saved it. */
  change: (apply: (data: RecordsData) => RecordsData) => void;
}

/**
 * Loads a workspace's records fresh each time it is opened.
 * Nothing is shown from before the load, and nothing is kept once it is closed.
 */
export function useRecordsData(
  store: RecordsStore | null,
  enabled: boolean,
): RecordsDataHandle {
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** Moves on with every load and change, so a slower load can tell it is old. */
  const version = useRef(0);

  useEffect(() => {
    if (!store || !enabled) return;
    let active = true;
    const counter = version;
    counter.current += 1;
    store
      .load()
      .then(
        (data) => active && setOutcome({ store, status: "ready", data }),
        () => active && setOutcome({ store, status: "error" }),
      )
      .catch(() => undefined);
    return () => {
      active = false;
      counter.current += 1;
      setOutcome(null);
    };
  }, [store, enabled, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const refresh = useCallback(() => {
    if (!store || !enabled) return;
    const asked = (version.current += 1);
    store
      .load()
      .then((data) => {
        if (asked !== version.current) return;
        setOutcome((current) =>
          current?.status === "ready"
            ? { store, status: "ready", data }
            : current,
        );
      })
      .catch(() => undefined);
  }, [store, enabled]);
  const change = useCallback((apply: (data: RecordsData) => RecordsData) => {
    version.current += 1;
    setOutcome((current) =>
      current?.status === "ready"
        ? { ...current, data: apply(current.data) }
        : current,
    );
  }, []);

  const state: RecordsDataState =
    !store || !enabled
      ? { status: "idle" }
      : outcome?.store === store
        ? outcome
        : { status: "loading" };
  return { state, reload, refresh, change };
}

/**
 * The local app state with the server's records in place of one workspace's.
 * Until they load it shows none, not what the device still holds. It is for
 * display: writes start from the saved state, which holds none of the server's.
 */
export function withRecordsData(
  local: AppState,
  mode: WorkspaceMode,
  data: RecordsData | null,
): AppState {
  const workspace = local.workspaces[mode];
  const records = data ?? { ...workspace, loans: [], payments: [], income: [] };
  return {
    ...local,
    workspaces: {
      ...local.workspaces,
      [mode]: {
        ...workspace,
        region: records.region ?? workspace.region,
        baseCurrency: records.baseCurrency,
        loans: records.loans,
        payments: records.payments,
        income: records.income,
      },
    },
  };
}
