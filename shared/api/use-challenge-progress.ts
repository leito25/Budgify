import { useCallback, useEffect, useRef, useState } from "react";
import {
  checkAnswer,
  withEntry,
  type AnswerRefusal,
  type AnswerResponse,
  type ChallengeProgress,
  type OptionId,
} from "../domain/challenges";
import type { WorkspaceMode } from "../domain/types";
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
 * Loads progress fresh whenever it is enabled or the workspace changes, and shows
 * nothing from before the load. An answer changes the progress only with what the
 * server saved.
 */
export function useChallengeProgress(
  store: ChallengeStore | null,
  enabled: boolean,
  workspace: WorkspaceMode,
): ChallengeHandle {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saving, setSaving] = useState(false);
  // A ref, so a second click in the same moment is stopped before state updates.
  const inFlight = useRef(false);
  // Bumped on every new load, so a late save is not applied to it.
  const generation = useRef(0);

  useEffect(() => {
    if (!store || !enabled) return;
    let active = true;
    store
      .load()
      .then((progress) => active && setLoaded({ status: "ready", progress }))
      .catch(() => active && setLoaded({ status: "error" }));
    return () => {
      active = false;
      generation.current += 1;
      setLoaded(null);
    };
  }, [store, enabled, workspace, attempt]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const progress = loaded?.status === "ready" ? loaded.progress : null;

  const answer = useCallback(
    async (number: number, option: OptionId): Promise<AnswerOutcome> => {
      if (!store || !progress) return { status: "refused", reason: "saving" };
      const check = checkAnswer(progress, number, option, inFlight.current);
      if (!check.ok) return { status: "refused", reason: check.reason };
      inFlight.current = true;
      setSaving(true);
      const startedAt = generation.current;
      try {
        const response = await store.answer(number, option);
        // A newer load may have missed this save, so ignore it and load again.
        if (generation.current !== startedAt) reload();
        else {
          setLoaded((current) =>
            current?.status === "ready"
              ? {
                  status: "ready",
                  progress: withEntry(current.progress, response.challenge),
                }
              : current,
          );
        }
        return { status: "saved", response };
      } catch (error) {
        // The server disagreed with the page, or a newer load may be out of date.
        const refused = error instanceof ApiError && error.status === 409;
        if (refused || generation.current !== startedAt) reload();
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
