import type { TranslationKey } from "../../shared/i18n";
import { isAndroidApp } from "../../shared/native/platform";

export function ThisPhoneSection({
  t,
}: {
  t: (key: TranslationKey) => string;
}) {
  if (!isAndroidApp()) return null;
  return (
    <section className="panel-card app-section" aria-labelledby="this-phone">
      <h2 id="this-phone">{t("phone.title")}</h2>
      <p>{t("phone.dataNotice")}</p>
    </section>
  );
}
