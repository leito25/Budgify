import type { DeviceCopy } from "../../shared/api/use-device-copy";
import type { TranslationKey } from "../../shared/i18n";
import { deviceKey } from "../../shared/native/wording";
import { CopyButton, CopyDetails } from "../personal/CopyOffer";

/** Keeps the copy action while the device holds records not yet copied. */
export function DeviceRecordsSection({
  deviceCopy,
  email,
  t,
}: {
  deviceCopy: DeviceCopy;
  email: string;
  t: (key: TranslationKey) => string;
}) {
  if (!deviceCopy.counts) return null;
  return (
    <section
      className="panel-card app-section"
      aria-labelledby="device-records"
    >
      <h2 id="device-records">
        {t("copy.sectionTitle").replace("{device}", t(deviceKey()))}
      </h2>
      <CopyDetails deviceCopy={deviceCopy} email={email} t={t} />
      <CopyButton deviceCopy={deviceCopy} t={t} />
    </section>
  );
}
