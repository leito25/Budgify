import { useState } from "react";
import type { TranslationKey } from "../../shared/i18n";
import { isAndroidApp } from "../../shared/native/platform";
import type { Reminders } from "../../shared/reminders/use-reminders";

export function PaymentRemindersSection({
  reminders,
  smallBusiness,
  t,
}: {
  reminders: Reminders;
  smallBusiness: boolean;
  t: (key: TranslationKey) => string;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!isAndroidApp()) return null;

  async function turn(on: boolean) {
    setBusy(true);
    setFailed(false);
    try {
      await reminders.turn(on);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <section className="panel-card app-section" aria-labelledby="reminders">
      <h2 id="reminders">{t("reminders.title")}</h2>
      <label className="reminder-switch">
        <input
          type="checkbox"
          role="switch"
          checked={reminders.on}
          disabled={busy}
          onChange={(event) => void turn(event.target.checked)}
        />
        {t("reminders.switch")}
      </label>
      <p className="small muted">{t("reminders.description")}</p>
      {smallBusiness && (
        <p className="small muted">{t("reminders.business")}</p>
      )}
      {reminders.blocked && (
        <p className="reminder-blocked" role="status">
          <span aria-hidden="true">⚠</span>
          {t("reminders.blocked")}
        </p>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {t("reminders.failed")}
        </p>
      )}
    </section>
  );
}
