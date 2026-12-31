import type { TranslationKey } from "../i18n";
import { isDesktopApp } from "../platform";

/** The desktop app keeps its own Personal records, apart from any browser's. */
export function DesktopDataNotice({
  t,
}: {
  t: (key: TranslationKey) => string;
}) {
  if (!isDesktopApp()) return null;
  return <p className="desktop-notice">{t("desktop.separateData")}</p>;
}
