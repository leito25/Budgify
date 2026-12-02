import { useCallback, useEffect, useRef, useState } from "react";
import {
  checkAnswer,
  withEntry,
  type AnswerRefusal,
  type AnswerResponse,
  type ChallengeProgress,
  type OptionId,
} from "../domain/challenges";
import { ApiError } from "./client";
import type { ChallengeStore } from "./challenge-store";

export type ChallengeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; progress: ChallengeProgress };

type Loaded =
  { status: "error" } | { status: "ready"; progress: ChallengeProgress };

export type AnswerOutcome =
  | { status: "saved"; response: AnswerResponse }
  | { status: "refused"; reason: AnswerRefusal }
  | { status: "failed"; unreachable: boolean };

export interface ChallengeHandle {
  state: ChallengeState;
  saving: boolean;
  reload: () => void;
  answer: (number: number, option: OptionId) => Promise<AnswerOutcome>;
}

/**
 * Loads progress fresh whenever it is enabled, and shows nothing from before the load.
 * An answer changes the progress only with what the server saved.
 */
export function useChallengeProgress(
  store: ChallengeStore | null,
  enabled: boolean,
): ChallengeHandle {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saving, setSaving] = useState(false);
  // A ref, so a second click in the same moment is stopped before state updates.
  const inFlight = useRef(false);

  useEffect(() => {
    if (!store || !enabled) return;
    let active = true;
    store
      .load()
      .then((progress) => active && setLoaded({ status: "ready", progress }))
      .catch(() => active && setLoaded({ status: "error" }));
    return () => {
      active = false;
      setLoaded(null);
    };
  }, [store, enabled, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const progress = loaded?.status === "ready" ? loaded.progress : null;

  const answer = useCallback(
    async (number: number, option: OptionId): Promise<AnswerOutcome> => {
      if (!store || !progress) return { status: "refused", reason: "saving" };
      const check = checkAnswer(progress, number, option, inFlight.current);
      if (!check.ok) return { status: "refused", reason: check.reason };
      inFlight.current = true;
      setSaving(true);
      try {
        const response = await store.answer(number, option);
        setLoaded({
          status: "ready",
          progress: withEntry(progress, response.challenge),
        });
        return { status: "saved", response };
      } catch (error) {
        // The server disagreed with the page, so show what it holds.
        if (error instanceof ApiError && error.status === 409) reload();
        const unreachable = error instanceof ApiError && error.status === null;
        return { status: "failed", unreachable };
      } finally {
        inFlight.current = false;
        setSaving(false);
      }
    },
    [store, progress, reload],
  );

  const state: ChallengeState =
    !store || !enabled ? { status: "idle" } : (loaded ?? { status: "loading" });
  return { state, saving, reload, answer };
}
