import { useState } from "react";
import type { TranslationKey } from "../i18n";
import { isAndroidApp } from "../native/platform";

const CLOSED_KEY = "budgify-phone-notice-closed";

function wasClosed(): boolean {
  try {
    return localStorage.getItem(CLOSED_KEY) !== null;
  } catch {
    return false;
  }
}

/** Says, in the app only, that Personal data is the phone's own. */
export function PhoneDataNotice({
  closable = false,
  t,
}: {
  /** A closed notice stays closed. */
  closable?: boolean;
  t: (key: TranslationKey) => string;
}) {
  const [closed, setClosed] = useState(() => closable && wasClosed());
  if (!isAndroidApp() || closed) return null;

  function close() {
    try {
      localStorage.setItem(CLOSED_KEY, "yes");
    } catch {
      // It closes for now, and shows again next time.
    }
    setClosed(true);
  }

  return (
    <div className="phone-notice" role="status">
      <p>{t("phone.dataNotice")}</p>
      {closable && (
        <button type="button" className="text-button" onClick={close}>
          {t("phone.dismiss")}
        </button>
      )}
    </div>
  );
}
