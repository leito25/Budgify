import type { PendingCopy } from "../domain/device-records";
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
  /** A copy of device records that the server has not confirmed yet. */
  /** By account, so one account's attempt never changes another's. */
  pendingCopies?: Record<string, PendingCopy>;
  /** The person chose **Not now**, so sign-in no longer offers the copy. */
  copyOfferClosed?: boolean;
  workspaces: Record<WorkspaceMode, Workspace>;
}
