import { useCallback, useEffect, useRef, useState } from "react";
import {
  sentChoices,
  type PreferenceChanges,
  type Preferences,
} from "../domain/preferences";
import type { PreferencesStore } from "./preferences-store";

/** What the app does with each fresh load, before it counts as loaded. */
export interface Restore {
  /** Copies the loaded record to this browser. */
  remember: (preferences: Preferences | null) => Promise<void>;
  /**
   * Makes the session match the record, and returns its sign-in id afterwards,
   * or undefined if the sign-in that asked has been replaced.
   */
  apply: (preferences: Preferences | null) => string | undefined;
}

export type PreferencesStatus =
  "loading" | "failed" | "none" | "ready" | "saving";

export interface PreferencesHandle {
  status: PreferencesStatus;
  /** The record in use; null while loading, after a failure or with none saved. */
  preferences: Preferences | null;
  /** Returns the record now in use, or null if the sign-in changed meanwhile. */
  save: (changes: PreferenceChanges) => Promise<Preferences | null>;
  /** Keeps the record in use, without loading again, under a new sign-in id. */
  carryOver: (signInId: string) => void;
  reload: () => void;
}

interface Held {
  owner: string;
  failed: boolean;
  preferences: Preferences | null;
}

function statusOf(held: Held | null, saving: boolean): PreferencesStatus {
  if (saving) return "saving";
  if (!held) return "loading";
  if (held.failed) return "failed";
  return held.preferences ? "ready" : "none";
}

/**
 * Loads the account's choices once per sign-in. An answer that arrives after a
 * sign-out or a new sign-in is dropped.
 */
export function usePreferences(
  store: PreferencesStore | null,
  signInId: string | undefined,
  restore: Restore,
): PreferencesHandle {
  const [held, setHeld] = useState<Held | null>(null);
  const [savingFor, setSavingFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(signInId);
  const restoring = useRef(restore);
  const carried = useRef<string | null>(null);
  const busy = useRef<string | null>(null);

  useEffect(() => {
    latest.current = signInId;
    restoring.current = restore;
  });

  useEffect(() => {
    if (!store || !signInId || carried.current === signInId) return;
    let active = true;
    async function load(from: PreferencesStore, asked: string) {
      try {
        const preferences = await from.get();
        if (!active) return;
        await restoring.current.remember(preferences);
        if (!active) return;
        const owner = restoring.current.apply(preferences);
        if (!owner) return;
        carried.current = owner;
        setHeld({ owner, failed: false, preferences });
      } catch {
        if (active) setHeld({ owner: asked, failed: true, preferences: null });
      }
    }
    void load(store, signInId);
    return () => {
      active = false;
    };
  }, [store, signInId, attempt]);

  const mine = held && held.owner === signInId ? held : null;
  const current = mine?.preferences ?? null;

  const save = useCallback(
    async (changes: PreferenceChanges) => {
      if (!store || !signInId || busy.current === signInId) return null;
      busy.current = signInId;
      setSavingFor(signInId);
      try {
        const saved = await store.save(changes);
        if (latest.current !== signInId) return null;
        // Only what was sent; a change made elsewhere waits for a reload.
        const preferences = current
          ? { ...current, ...sentChoices(saved, changes) }
          : saved;
        setHeld({ owner: signInId, failed: false, preferences });
        return preferences;
      } catch (error) {
        if (latest.current !== signInId) return null;
        throw error;
      } finally {
        if (busy.current === signInId) busy.current = null;
        setSavingFor((now) => (now === signInId ? null : now));
      }
    },
    [store, signInId, current],
  );

  const carryOver = useCallback((next: string) => {
    carried.current = next;
    latest.current = next;
    setHeld((now) => now && { ...now, owner: next });
  }, []);

  const reload = useCallback(() => {
    carried.current = null;
    setHeld(null);
    setAttempt((count) => count + 1);
  }, []);

  return {
    status: statusOf(mine, savingFor !== null && savingFor === signInId),
    preferences: current,
    save,
    carryOver,
    reload,
  };
}
