import { useRef, useState, type ReactElement } from "react";
import type {
  BusinessSettingsData,
  BusinessSettingsStore,
} from "../../shared/api/business-settings-store";
import { ApiError } from "../../shared/api/client";
import { personLabel } from "../../shared/components/AuditNote";
import {
  draftFromSettings,
  settingsForSave,
  settingsFromDraft,
  validateBusinessSettings,
  type SettingsField,
} from "../../shared/domain/business-settings";
import type { Language, TranslationKey } from "../../shared/i18n";
import { Field } from "../../shared/ui/Field";
import { settingsMessage } from "../../shared/ui/validation-message";
import { useBusinessSettings } from "./use-business-settings";

type Translate = (key: TranslationKey) => string;
type Errors = Partial<Record<SettingsField, string>>;
type Outcome = "idle" | "saving" | "saved" | "failed";

interface BusinessSettingsPageProps {
  store: BusinessSettingsStore;
  language: Language;
  t: Translate;
}

export function BusinessSettingsPage({
  store,
  language,
  t,
}: BusinessSettingsPageProps) {
  const { load, retry } = useBusinessSettings(store);
  return (
    <section className="page-section biz-page">
      <div className="page-heading">
        <h1>{t("bizSettings.title")}</h1>
      </div>
      {load.status === "loading" && (
        <p className="storage-banner" role="status">
          {t("bizSettings.loading")}
        </p>
      )}
      {load.status === "error" && (
        <div className="storage-banner" role="alert">
          <p>{t("bizSettings.loadError")}</p>
          <button type="button" className="button secondary" onClick={retry}>
            {t("api.retry")}
          </button>
        </div>
      )}
      {load.status === "ready" && (
        <SettingsForm
          store={store}
          initial={load.data}
          language={language}
          t={t}
        />
      )}
    </section>
  );
}

function SettingsForm({
  store,
  initial,
  language,
  t,
}: BusinessSettingsPageProps & { initial: BusinessSettingsData }) {
  const [stored, setStored] = useState(initial);
  const [draft, setDraft] = useState(() => draftFromSettings(initial.settings));
  const [errors, setErrors] = useState<Errors>({});
  const [outcome, setOutcome] = useState<Outcome>("idle");

  function change(field: SettingsField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  const inFlight = useRef(false);

  async function save() {
    if (inFlight.current) return;
    const submitted = draft;
    const found = validateBusinessSettings(settingsFromDraft(draft));
    setErrors(errorsFrom(found, t));
    if (found.length > 0) return setOutcome("idle");
    inFlight.current = true;
    setOutcome("saving");
    try {
      const saved = await store.save(settingsForSave(submitted));
      setStored(saved);
      // Only fields untouched since submission take the server's values.
      const fresh = draftFromSettings(saved.settings);
      setDraft((current) => {
        const next = { ...current };
        for (const field of Object.keys(fresh) as SettingsField[]) {
          if (current[field] === submitted[field]) next[field] = fresh[field];
        }
        return next;
      });
      setOutcome("saved");
    } catch (error) {
      // The typed text stays, and the stored values are not touched.
      if (error instanceof ApiError) setErrors(serverErrors(error));
      setOutcome("failed");
    } finally {
      inFlight.current = false;
    }
  }

  const input = (field: SettingsField, label: TranslationKey, rest = {}) => (
    <Field label={t(label)} error={errors[field]}>
      <input
        id={`biz-${field}`}
        value={draft[field]}
        onChange={(event) => change(field, event.target.value)}
        aria-invalid={Boolean(errors[field])}
        {...rest}
      />
    </Field>
  );
  const mono = { className: "mono" };

  return (
    <form
      className="biz-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {stored.settings.companyName === "" && (
        <p className="auth-notice" role="status">
          {t("bizSettings.namePrompt")}
        </p>
      )}
      <fieldset className="panel-card biz-group">
        <legend>{t("bizSettings.company")}</legend>
        {input("companyName", "bizSettings.companyName")}
        <Field label={t("bizSettings.address")} error={errors.address}>
          <textarea
            id="biz-address"
            rows={3}
            value={draft.address}
            onChange={(event) => change("address", event.target.value)}
            aria-invalid={Boolean(errors.address)}
          />
        </Field>
        {input("email", "bizSettings.email", { type: "email" })}
        {input("phone", "bizSettings.phone", { type: "tel" })}
      </fieldset>
      <fieldset className="panel-card biz-group">
        <legend>{t("bizSettings.billing")}</legend>
        {input("taxRate", "bizSettings.taxRate", {
          ...mono,
          type: "number",
          step: "any",
        })}
        {input("taxLabel", "bizSettings.taxLabel")}
        <p className="small muted">{t("bizSettings.taxLabelHint")}</p>
        {input("paymentTerms", "bizSettings.paymentTerms", {
          ...mono,
          type: "number",
          step: "1",
        })}
        {input("quotePrefix", "bizSettings.quotePrefix", mono)}
        {input("invoicePrefix", "bizSettings.invoicePrefix", mono)}
        <p className="small muted">{t("bizSettings.prefixHint")}</p>
      </fieldset>
      <SaveBar stored={stored} outcome={outcome} language={language} t={t} />
      <PeopleList people={stored.people} t={t} />
    </form>
  );
}

function errorsFrom(
  issues: ReturnType<typeof validateBusinessSettings>,
  t: Translate,
): Errors {
  const errors: Errors = {};
  for (const issue of issues) errors[issue.field] ??= settingsMessage(issue, t);
  return errors;
}

function serverErrors(error: ApiError): Errors {
  return error.fieldErrors as Errors;
}

function SaveBar({
  stored,
  outcome,
  language,
  t,
}: {
  stored: BusinessSettingsData;
  outcome: Outcome;
  language: Language;
  t: Translate;
}): ReactElement {
  const { changedBy, changedAt } = stored.settings;
  return (
    <div className="biz-save">
      <button
        type="submit"
        className="button primary biz-button"
        disabled={outcome === "saving"}
      >
        {outcome === "saving" ? t("bizSettings.saving") : t("bizSettings.save")}
      </button>
      <div className="small muted" role="status">
        {outcome === "saved" && <p>{t("bizSettings.saved")}</p>}
        {outcome === "failed" && (
          <p className="biz-failure">{t("bizSettings.saveError")}</p>
        )}
        {changedBy && changedAt && (
          <p>
            {t("bizSettings.lastChanged")
              .replace("{person}", personLabel(changedBy))
              .replace("{date}", formatMoment(changedAt, language))}
          </p>
        )}
      </div>
    </div>
  );
}

function formatMoment(value: string, language: Language): string {
  return new Intl.DateTimeFormat(language === "es" ? "es-CO" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function PeopleList({
  people,
  t,
}: {
  people: BusinessSettingsData["people"];
  t: Translate;
}) {
  return (
    <section className="panel-card biz-group" aria-labelledby="people-title">
      <h2 id="people-title">{t("bizSettings.people")}</h2>
      <p className="small muted">{t("bizSettings.peopleNote")}</p>
      {people.length === 0 ? (
        <p className="small">{t("bizSettings.peopleEmpty")}</p>
      ) : (
        <ul className="biz-people">
          {people.map((person) => (
            <li key={person.id}>{personLabel(person)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
