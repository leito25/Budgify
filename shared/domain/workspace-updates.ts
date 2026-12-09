import type { AppState } from "../storage/model";
import type { Workspace, WorkspaceMode } from "./types";

/** The state with the session's locked workspace as the active one. */
export function inWorkspace(
  state: AppState,
  locked: WorkspaceMode | undefined,
): AppState {
  return locked ? { ...state, activeMode: locked } : state;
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
