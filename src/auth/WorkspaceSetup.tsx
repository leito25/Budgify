import { useState } from "react";
import { DesktopDataNotice } from "../../shared/components/DesktopDataNotice";
import { PhoneDataNotice } from "../../shared/components/PhoneDataNotice";
import { StorageBanner } from "../../shared/components/StorageBanner";
import type { Preferences } from "../../shared/domain/preferences";
import type {
  Currency,
  Region,
  WorkspaceMode,
} from "../../shared/domain/types";
import type { Language, TranslationKey } from "../../shared/i18n";
import { isDesktopApp } from "../../shared/platform";
import type { StorageMode } from "../../shared/storage/repository";

export function WorkspaceSetup({
  start,
  startingRegion,
  firstSetup,
  rememberedCurrency,
  language,
  onLanguage,
  onContinue,
  saving,
  storageMode,
  t,
  error,
}: {
  start: Preferences;
  startingRegion: Region;
  /** A browser that is not set up is also asked for its region. */
  firstSetup: boolean;
  /** The currency to show for a workspace, if the browser remembers one. */
  rememberedCurrency: (mode: WorkspaceMode) => Currency | null;
  language: Language;
  onLanguage: (language: Language) => void;
  onContinue: (region: Region | undefined, choices: Preferences) => void;
  saving: boolean;
  storageMode: StorageMode;
  t: (key: TranslationKey) => string;
  error: string;
}) {
  const [region, setRegion] = useState(startingRegion);
  const [workspace, setWorkspace] = useState(start.workspace);
  const [currency, setCurrency] = useState(start.currency);
  const [askRegion] = useState(firstSetup);
  function selectWorkspace(next: WorkspaceMode) {
    setWorkspace(next);
    setCurrency(rememberedCurrency(next) ?? currency);
  }
  return (
    <main className="signin-screen">
      <form
        className="signin-card"
        onSubmit={(event) => {
          event.preventDefault();
          onContinue(askRegion ? region : undefined, {
            workspace,
            currency,
            language,
          });
        }}
      >
        <div className="brand-mark">b.</div>
        <p className="eyebrow">{t("app.name")}</p>
        <h1>{t("signin.title")}</h1>
        {askRegion && (
          <>
            <label>
              {t("workspace.region")}
              <select
                value={region}
                onChange={(event) => {
                  const nextRegion = event.target.value as Region;
                  setRegion(nextRegion);
                  setCurrency(nextRegion === "CO" ? "COP" : "USD");
                }}
              >
                <option value="CO">{t("workspace.colombia")}</option>
                <option value="US">{t("workspace.us")}</option>
              </select>
            </label>
            <p className="small muted">{t("signin.regionNote")}</p>
          </>
        )}
        <label>
          {t("signin.mode")}
          <select
            value={workspace}
            onChange={(event) =>
              selectWorkspace(event.target.value as WorkspaceMode)
            }
          >
            <option value="personal">{t("workspace.personal")}</option>
            <option value="business">{t("workspace.business")}</option>
          </select>
        </label>
        <label>
          {t("common.currency")}
          <select
            value={currency}
            onChange={(event) => setCurrency(event.target.value as Currency)}
          >
            <option value="COP">COP</option>
            <option value="USD">USD</option>
          </select>
        </label>
        <label>
          {t("common.language")}
          <select
            value={language}
            onChange={(event) => onLanguage(event.target.value as Language)}
          >
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
        <p className="privacy-note">
          {t(isDesktopApp() ? "desktop.privacy" : "signin.privacy")}
        </p>
        <DesktopDataNotice t={t} />
        <PhoneDataNotice t={t} />
        <StorageBanner storageMode={storageMode} t={t} />
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <button type="submit" className="button sea-green" disabled={saving}>
          {saving ? t("preferences.saving") : t("signin.continue")}
        </button>
      </form>
    </main>
  );
}
