import type { TranslationKey } from "../i18n";

/** Shown while the saved name is blank. It never blocks the page below it. */
export function NameNotice({ t }: { t: (key: TranslationKey) => string }) {
  return (
    <p className="name-notice" role="status">
      <a href="#settings">{t("notice.addName")}</a>
    </p>
  );
}
