import type { AppState } from "../storage/model";
import type { PreferenceChanges } from "./preferences";
import type { Currency, Workspace, WorkspaceMode } from "./types";

/** The state with the session's locked workspace as the active one. */
export function inWorkspace(
  state: AppState,
  locked: WorkspaceMode | undefined,
): AppState {
  return locked ? { ...state, activeMode: locked } : state;
}

function withCurrency(state: AppState, currency: Currency): AppState {
  const { personal, business } = state.workspaces;
  return {
    ...state,
    workspaces: {
      personal: { ...personal, displayCurrency: currency },
      business: { ...business, displayCurrency: currency },
    },
  };
}

/** Lays an account's choices over browser state. */
export function withChoices(
  state: AppState,
  { workspace, currency, language }: PreferenceChanges,
): AppState {
  const next = {
    ...state,
    activeMode: workspace ?? state.activeMode,
    language: language ?? state.language,
  };
  return currency ? withCurrency(next, currency) : next;
}

/** Replaces the record with the same id, or appends it when it is new. */
export function upsertById<T extends { id: string }>(
  items: T[],
  record: T,
): T[] {
  return items.some((item) => item.id === record.id)
    ? items.map((item) => (item.id === record.id ? record : item))
    : [...items, record];
}

export function removeById<T extends { id: string }>(
  items: T[],
  id: string,
): T[] {
  return items.filter((item) => item.id !== id);
}

export function updateActiveWorkspace(
  state: AppState,
  change: (workspace: Workspace) => Workspace,
): AppState {
  return {
    ...state,
    workspaces: {
      ...state.workspaces,
      [state.activeMode]: change(state.workspaces[state.activeMode]),
    },
  };
}
