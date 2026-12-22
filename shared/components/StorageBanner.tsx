import type { TranslationKey } from "../i18n";
import type { StorageMode } from "../storage/repository";

export function StorageBanner({
  storageMode,
  t,
}: {
  storageMode: StorageMode;
  t: (key: TranslationKey) => string;
}) {
  if (storageMode === "indexeddb") return null;
  return (
    <div className={`storage-banner ${storageMode}`} role="status">
      {t(
        storageMode === "localstorage"
          ? "storage.localstorage"
          : "storage.memory",
      )}
    </div>
  );
}
