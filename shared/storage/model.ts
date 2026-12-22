import type { Workspace, WorkspaceMode } from "../domain/types";
import type { Language } from "../i18n";

export const CURRENT_SCHEMA_VERSION = 6;

export type Theme = "light" | "dark" | "system";
export type ExchangeRateCache = Partial<Record<string, number>>;

export interface AppState {
  schemaVersion: number;
  /** True once the person has chosen a starting workspace and currency. */
  hasChosenWorkspace: boolean;
  activeMode: WorkspaceMode;
  language: Language;
  theme: Theme;
  /** The account the remembered currency and language belong to, if recorded. */
  preferencesOwner?: string;
  /** A language picked on the sign-in screen since an account's was last copied here. */
  signedOutLanguage?: Language;
  exchangeRateCache: ExchangeRateCache;
  workspaces: Record<WorkspaceMode, Workspace>;
}
