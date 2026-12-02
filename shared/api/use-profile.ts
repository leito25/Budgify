import { useCallback, useEffect, useRef, useState } from "react";
import type { HistoryEntry, Profile, ProfileValues } from "../domain/profile";
import type { ProfileStore } from "./profile-store";

type Outcome = { status: "ready"; profile: Profile } | { status: "error" };

interface Loaded {
  owner: string;
  store: ProfileStore;
  outcome: Outcome;
  /** Counts the saves that reached the server, so the history can be read again. */
  revision: number;
}

export interface ProfileHandle {
  /** True only once a fresh load for this person has succeeded. */
  loaded: boolean;
  /** True when the load for this person failed. */
  failed: boolean;
  profile: Profile | null;
  /** Changes with every save the server answered, even one that changed nothing. */
  revision: number;
  /** Saves and returns what the server stored, or null if the person changed meanwhile. */
  save: (values: ProfileValues) => Promise<Profile | null>;
  reload: () => void;
}

/**
 * Loads the signed-in person's settings. Nothing is shown from before the load,
 * and an answer that arrives after sign-out or for another person is dropped.
 */
export function useProfile(
  store: ProfileStore | null,
  personId: string | null,
): ProfileHandle {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ store, personId });

  useEffect(() => {
    latest.current = { store, personId };
    if (!store || !personId) return;
    let active = true;
    const answer = (outcome: Outcome) =>
      active && setLoaded({ owner: personId, store, outcome, revision: 0 });
    store
      .get()
      .then((profile) => answer({ status: "ready", profile }))
      .catch(() => answer({ status: "error" }));
    return () => {
      active = false;
      setLoaded(null);
    };
  }, [store, personId, attempt]);

  const save = useCallback(
    async (values: ProfileValues) => {
      if (!store || !personId) return null;
      const saved = await store.save(values);
      const now = latest.current;
      if (now.store !== store || now.personId !== personId) return null;
      setLoaded((previous) => ({
        owner: personId,
        store,
        outcome: { status: "ready", profile: saved },
        revision: (previous?.revision ?? 0) + 1,
      }));
      return saved;
    },
    [store, personId],
  );

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const mine =
    loaded && loaded.owner === personId && loaded.store === store
      ? loaded
      : null;
  const current = mine?.outcome ?? null;
  return {
    loaded: current?.status === "ready",
    failed: current?.status === "error",
    profile: current?.status === "ready" ? current.profile : null,
    revision: mine?.revision ?? 0,
    save,
    reload,
  };
}

export const HISTORY_PAGE_SIZE = 50;

export interface HistoryHandle {
  entries: HistoryEntry[];
  total: number;
  status: "loading" | "ready" | "error";
  loadingMore: boolean;
  hasMore: boolean;
  showMore: () => void;
}

interface HistoryState {
  key: string;
  entries: HistoryEntry[];
  total: number;
  status: "loading" | "ready" | "error";
  loadingMore: boolean;
}

const LOADING: Omit<HistoryState, "key"> = {
  entries: [],
  total: 0,
  status: "loading",
  loadingMore: false,
};

/**
 * The newest history entries, loaded again whenever the settings change, with
 * older pages added by `showMore`. A late answer for an earlier load is dropped.
 */
export function useProfileHistory(
  store: ProfileStore | null,
  personId: string | null,
  version: string | null,
): HistoryHandle {
  const key = `${personId}|${version}`;
  const [state, setState] = useState<HistoryState>({ key, ...LOADING });
  const latestKey = useRef(key);

  useEffect(() => {
    latestKey.current = key;
    if (!store || !personId) return;
    let active = true;
    store
      .getHistory(HISTORY_PAGE_SIZE, 0)
      .then(
        (page) =>
          active &&
          setState({
            key,
            entries: page.entries,
            total: page.total,
            status: "ready",
            loadingMore: false,
          }),
      )
      .catch(() => active && setState({ key, ...LOADING, status: "error" }));
    return () => {
      active = false;
    };
  }, [store, personId, key]);

  const current = state.key === key ? state : { key, ...LOADING };
  const showMore = useCallback(() => {
    if (!store || state.key !== key || state.status !== "ready") return;
    setState({ ...state, loadingMore: true });
    store
      .getHistory(HISTORY_PAGE_SIZE, state.entries.length)
      .then((page) => {
        if (latestKey.current !== key) return;
        setState({
          key,
          entries: [...state.entries, ...page.entries],
          total: page.total,
          status: "ready",
          loadingMore: false,
        });
      })
      .catch(() => {
        if (latestKey.current === key)
          setState({ ...state, loadingMore: false });
      });
  }, [store, state, key]);

  return {
    entries: current.entries,
    total: current.total,
    status: current.status,
    loadingMore: current.loadingMore,
    hasMore:
      current.status === "ready" && current.entries.length < current.total,
    showMore,
  };
}
