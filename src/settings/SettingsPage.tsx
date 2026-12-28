import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ProfileRefusedError } from "../../shared/api/profile-store";
import type {
  HistoryHandle,
  ProfileHandle,
} from "../../shared/api/use-profile";
import {
  ADDRESS_MAX,
  EMAIL_MAX,
  NAME_MAX,
  PHONE_MAX,
  PHONE_MAX_DIGITS,
  PHONE_MIN_DIGITS,
  PROFILE_FIELDS,
  validateProfile,
  type HistoryEntry,
  type Profile,
  type ProfileErrorKey,
  type ProfileErrors,
  type ProfileField,
  type ProfileValues,
} from "../../shared/domain/profile";
import type { Language, TranslationKey } from "../../shared/i18n";
import { Field } from "../../shared/ui/Field";

type Translate = (key: TranslationKey) => string;

const LIMITS: Record<string, { max?: number; min?: number }> = {
  "name.tooLong": { max: NAME_MAX },
  "address.tooLong": { max: ADDRESS_MAX },
  "email.tooLong": { max: EMAIL_MAX },
  "phone.tooLong": { max: PHONE_MAX },
  "phone.tooFewDigits": { min: PHONE_MIN_DIGITS },
  "phone.tooManyDigits": { max: PHONE_MAX_DIGITS },
};

function errorText(key: ProfileErrorKey, t: Translate): string {
  const limit = LIMITS[key] ?? {};
  return t(`settings.error.${key}` as TranslationKey)
    .replace("{max}", String(limit.max))
    .replace("{min}", String(limit.min));
}

const LABELS: Record<ProfileField, TranslationKey> = {
  name: "settings.name",
  address: "settings.address",
  email: "settings.email",
  phone: "settings.phone",
};

function formatTime(
  value: string,
  language: Language,
  timeZone: string | undefined,
): string {
  return new Intl.DateTimeFormat(language === "es" ? "es-CO" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

interface SettingsPageProps {
  profile: ProfileHandle;
  history: HistoryHandle;
  language: Language;
  t: Translate;
  /** Defaults to the person's own time zone. */
  timeZone?: string;
  /** The account's workspace preferences, which load apart from the details. */
  preferences?: ReactNode;
  /** Sections that only the Android app shows. */
  appSections?: ReactNode;
}

export function SettingsPage({
  profile,
  history,
  language,
  t,
  timeZone,
  preferences,
  appSections,
}: SettingsPageProps) {
  return (
    <section className="settings-page">
      <div className="page-heading">
        <div>
          <h1>{t("settings.title")}</h1>
        </div>
      </div>
      {preferences}
      {appSections}
      <p className="muted settings-intro">{t("settings.intro")}</p>
      {profile.profile ? (
        <SettingsForm
          saved={profile.profile}
          onSave={profile.save}
          language={language}
          timeZone={timeZone}
          t={t}
        />
      ) : (
        <LoadStatus failed={profile.failed} onRetry={profile.reload} t={t} />
      )}
      {profile.profile && (
        <HistoryList
          history={history}
          language={language}
          timeZone={timeZone}
          t={t}
        />
      )}
    </section>
  );
}

function LoadStatus({
  failed,
  onRetry,
  t,
}: {
  failed: boolean;
  onRetry: () => void;
  t: Translate;
}) {
  if (!failed)
    return (
      <p className="panel-card" role="status">
        {t("settings.loading")}
      </p>
    );
  return (
    <div className="panel-card" role="alert">
      <p>{t("settings.loadError")}</p>
      <button type="button" className="button primary" onClick={onRetry}>
        {t("settings.retry")}
      </button>
    </div>
  );
}

const asValues = (profile: Profile): ProfileValues => ({
  name: profile.name,
  address: profile.address,
  email: profile.email,
  phone: profile.phone,
});

function SettingsForm({
  saved,
  onSave,
  language,
  timeZone,
  t,
}: {
  saved: Profile;
  onSave: ProfileHandle["save"];
  language: Language;
  timeZone: string | undefined;
  t: Translate;
}) {
  const [draft, setDraft] = useState<ProfileValues>(asValues(saved));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [saving, setSaving] = useState(false);
  const [outcome, setOutcome] = useState<"saved" | "failed" | null>(null);
  const controls = useRef<
    Partial<Record<ProfileField, HTMLInputElement | HTMLTextAreaElement | null>>
  >({});

  // A person with no name yet is here to add one. Decided once, so a save never moves focus.
  const [focusName] = useState(!saved.name);
  useEffect(() => {
    // Without scrolling, so the page still opens at its top on a phone.
    if (focusName) controls.current.name?.focus({ preventScroll: true });
  }, [focusName]);

  function focusFirst(found: ProfileErrors) {
    const first = PROFILE_FIELDS.find((field) => found[field]);
    if (first) controls.current[first]?.focus();
  }

  function change(field: ProfileField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setOutcome(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateProfile(draft);
    setErrors(found);
    setOutcome(null);
    if (Object.keys(found).length > 0) return focusFirst(found);
    setSaving(true);
    try {
      const stored = await onSave(draft);
      if (stored) {
        // Keep anything typed while the save was pending; only adopt the stored values
        // when the form still holds exactly what was submitted.
        const submitted = draft;
        setDraft((current) =>
          PROFILE_FIELDS.every((name) => current[name] === submitted[name])
            ? asValues(stored)
            : current,
        );
        setOutcome("saved");
      }
    } catch (error) {
      const refused = error instanceof ProfileRefusedError;
      setErrors(refused ? error.errors : {});
      setOutcome(refused ? null : "failed");
      if (refused) focusFirst(error.errors);
    } finally {
      setSaving(false);
    }
  }

  const field = (name: ProfileField, extra: { mono?: boolean } = {}) => {
    const shared = {
      id: `settings-${name}`,
      value: draft[name],
      "aria-invalid": errors[name] ? true : undefined,
      className: extra.mono ? "mono" : undefined,
      onChange: (event: { target: { value: string } }) =>
        change(name, event.target.value),
    };
    const error = errors[name];
    return (
      <Field label={t(LABELS[name])} error={error && errorText(error, t)}>
        {name === "address" ? (
          <textarea
            {...shared}
            ref={(node) => {
              controls.current[name] = node;
            }}
            rows={4}
          />
        ) : (
          <input
            {...shared}
            ref={(node) => {
              controls.current[name] = node;
            }}
            type="text"
            inputMode={
              name === "phone" ? "tel" : name === "email" ? "email" : undefined
            }
            autoComplete="off"
          />
        )}
      </Field>
    );
  };

  return (
    <form className="panel-card settings-form" onSubmit={submit} noValidate>
      {field("name")}
      {field("address")}
      {field("email", { mono: true })}
      {field("phone", { mono: true })}
      <div className="settings-actions">
        <button
          type="submit"
          className="button settings-save"
          disabled={saving}
        >
          {saving ? t("settings.saving") : t("settings.save")}
        </button>
        <p className="small muted settings-updated">
          <span>{t("settings.lastUpdated")}: </span>
          <strong>
            {saved.updatedAt
              ? formatTime(saved.updatedAt, language, timeZone)
              : t("settings.notSavedYet")}
          </strong>
        </p>
      </div>
      {outcome === "saved" && (
        <p className="settings-result" role="status">
          {t("settings.saved")}
        </p>
      )}
      {outcome === "failed" && (
        <p className="field-error" role="alert">
          {t("settings.saveError")}
        </p>
      )}
    </form>
  );
}

function HistoryValue({ value, t }: { value: string; t: Translate }) {
  return value ? (
    <q className="history-value">{value}</q>
  ) : (
    <em className="history-value">{t("settings.blank")}</em>
  );
}

function HistoryItem({
  entry,
  language,
  timeZone,
  t,
}: {
  entry: HistoryEntry;
  language: Language;
  timeZone: string | undefined;
  t: Translate;
}) {
  return (
    <li className="history-entry">
      <time dateTime={entry.changedAt}>
        {formatTime(entry.changedAt, language, timeZone)}
      </time>
      <ul>
        {PROFILE_FIELDS.map((name) => {
          const change = entry.changes[name];
          return (
            change && (
              <li key={name}>
                <strong>{t(LABELS[name])}</strong> {t("settings.from")}{" "}
                <HistoryValue value={change.from} t={t} /> {t("settings.to")}{" "}
                <HistoryValue value={change.to} t={t} />
              </li>
            )
          );
        })}
      </ul>
    </li>
  );
}

function HistoryList({
  history,
  language,
  timeZone,
  t,
}: {
  history: HistoryHandle;
  language: Language;
  timeZone: string | undefined;
  t: Translate;
}) {
  return (
    <section className="panel-card settings-history" aria-labelledby="history">
      <h2 id="history">{t("settings.history")}</h2>
      {history.status === "loading" && (
        <p className="muted" role="status">
          {t("settings.loading")}
        </p>
      )}
      {history.status === "error" && (
        <p className="field-error" role="alert">
          {t("settings.historyError")}
        </p>
      )}
      {history.status === "ready" && history.entries.length === 0 && (
        <p className="muted">{t("settings.historyEmpty")}</p>
      )}
      {history.entries.length > 0 && (
        <ol className="history-list">
          {history.entries.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              language={language}
              timeZone={timeZone}
              t={t}
            />
          ))}
        </ol>
      )}
      {history.hasMore && (
        <button
          type="button"
          className="button secondary"
          disabled={history.loadingMore}
          onClick={history.showMore}
        >
          {t("settings.showMore")}
        </button>
      )}
    </section>
  );
}
