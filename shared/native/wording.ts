import type { TranslationKey } from "../i18n";
import { isDesktopApp } from "../platform";
import { isAndroidApp } from "./platform";

/** Text that says "this browser" on the web says "this phone" in the app. */
const PHONE_TEXT: Partial<Record<TranslationKey, TranslationKey>> = {
  "storage.localstorage": "storage.localstorage.phone",
};

export function platformKey(key: TranslationKey): TranslationKey {
  return (isAndroidApp() && PHONE_TEXT[key]) || key;
}

/** The word for where the app is running: a browser, phone or computer. */
export function deviceKey(): TranslationKey {
  if (isAndroidApp()) return "device.phone";
  return isDesktopApp() ? "device.computer" : "device.browser";
}
