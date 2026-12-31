import type { TranslationKey } from "../i18n";
import { isAndroidApp } from "./platform";

/** Text that says "this browser" on the web says "this phone" in the app. */
const PHONE_TEXT: Partial<Record<TranslationKey, TranslationKey>> = {
  "signin.privacy": "signin.privacy.phone",
  "storage.localstorage": "storage.localstorage.phone",
};

export function platformKey(key: TranslationKey): TranslationKey {
  return (isAndroidApp() && PHONE_TEXT[key]) || key;
}
