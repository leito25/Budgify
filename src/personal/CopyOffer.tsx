import type { DeviceCopy } from "../../shared/api/use-device-copy";
import type { TranslationKey } from "../../shared/i18n";
import { deviceKey } from "../../shared/native/wording";
import { Dialog } from "../../shared/ui/Dialog";
import "./personal.css";

type Translate = (key: TranslationKey) => string;

interface Props {
  deviceCopy: DeviceCopy;
  email: string;
  t: Translate;
}

/** What would be copied, where to, and why it may not be possible yet. */
export function CopyDetails({ deviceCopy, email, t }: Props) {
  const { counts, conversion, available, failure } = deviceCopy;
  if (!counts) return null;
  const device = t(deviceKey());
  const count = (number: number, kind: "loan" | "income") =>
    t(`copy.${kind}.${number === 1 ? "one" : "other"}`).replace(
      "{count}",
      String(number),
    );
  return (
    <div className="copy-details">
      <p>
        {t("copy.summary")
          .replace("{device}", device)
          .replace("{loans}", count(counts.loans, "loan"))
          .replace("{income}", count(counts.income, "income"))
          .replace("{email}", email)}
      </p>
      <p>{t("copy.stays").replace("{device}", device)}</p>
      {conversion && available && (
        <p>
          {t("copy.converted")
            .replace("{from}", conversion.from)
            .replace("{to}", conversion.to)}
        </p>
      )}
      {!available && (
        <p role="status">{t("copy.noRate").replace("{device}", device)}</p>
      )}
      {failure && (
        <p className="field-error" role="alert">
          {t("copy.failed").replace("{device}", device)}
          {failure.record &&
            ` ${t("copy.refused").replace("{name}", failure.record)}`}
        </p>
      )}
    </div>
  );
}

export function CopyButton({ deviceCopy, t }: Omit<Props, "email">) {
  return (
    <button
      type="button"
      className="button sea-green"
      disabled={deviceCopy.copying || !deviceCopy.available}
      onClick={deviceCopy.copy}
    >
      {t(deviceCopy.copying ? "copy.copying" : "copy.confirm")}
    </button>
  );
}

export function CopyOffer(props: Props) {
  const { deviceCopy, t } = props;
  // Every way of closing is **Not now**, which waits for a copy under way.
  const close = () => {
    if (!deviceCopy.copying) deviceCopy.close();
  };
  return (
    <Dialog
      className="copy-offer"
      title={t("copy.title")}
      onClose={close}
      footer={
        <>
          <button
            type="button"
            className="button secondary"
            disabled={deviceCopy.copying}
            onClick={close}
          >
            {t("copy.later")}
          </button>
          <CopyButton deviceCopy={deviceCopy} t={t} />
        </>
      }
    >
      <CopyDetails {...props} />
    </Dialog>
  );
}
