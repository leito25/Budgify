import type { TranslationKey } from "../../shared/i18n";

type Translate = (key: TranslationKey) => string;

export function PreferencesLoading({ t }: { t: Translate }) {
  return (
    <main className="loading-screen">
      <p role="status">{t("preferences.loading")}</p>
    </main>
  );
}

export function PreferencesLoadError({
  onRetry,
  onSignOut,
  t,
}: {
  onRetry: () => void;
  onSignOut: () => void;
  t: Translate;
}) {
  return (
    <main className="loading-screen">
      <div className="panel-card preferences-gate">
        <p role="alert">{t("preferences.loadError")}</p>
        <button type="button" className="button primary" onClick={onRetry}>
          {t("api.retry")}
        </button>
        <button type="button" className="button secondary" onClick={onSignOut}>
          {t("nav.signOut")}
        </button>
      </div>
    </main>
  );
}
