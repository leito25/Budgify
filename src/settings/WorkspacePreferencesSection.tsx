import { useState, type FormEvent } from "react";
import {
  changedPreferences,
  type PreferenceChanges,
  type Preferences,
} from "../../shared/domain/preferences";
import type { TranslationKey } from "../../shared/i18n";

export function WorkspacePreferencesSection({
  inUse,
  saving,
  onSave,
  t,
}: {
  inUse: Preferences;
  saving: boolean;
  /** Rejects when the changes could not be saved. */
  onSave: (changes: PreferenceChanges) => Promise<void>;
  t: (key: TranslationKey) => string;
}) {
  // Only what the person touched, so the rest follows the choices in use.
  const [edits, setEdits] = useState<PreferenceChanges>({});
  const [failed, setFailed] = useState(false);
  const shown = { ...inUse, ...edits };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const changes = changedPreferences(inUse, shown);
    setFailed(false);
    if (Object.keys(changes).length === 0) return;
    try {
      await onSave(changes);
      setEdits({});
    } catch {
      setFailed(true);
    }
  }

  const field = <Field extends keyof Preferences>(
    name: Field,
    label: string,
    options: [Preferences[Field], string][],
  ) => (
    <label className="field">
      <span>{label}</span>
      <select
        value={shown[name]}
        disabled={saving}
        onChange={(event) => {
          setEdits({ ...edits, [name]: event.target.value });
          setFailed(false);
        }}
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form
      className="panel-card workspace-preferences"
      aria-labelledby="workspace-preferences"
      onSubmit={submit}
    >
      <h2 id="workspace-preferences">{t("preferences.title")}</h2>
      <div className="preferences-fields">
        {field("workspace", t("signin.mode"), [
          ["personal", t("workspace.personal")],
          ["business", t("workspace.business")],
        ])}
        {field("currency", t("common.currency"), [
          ["COP", "COP"],
          ["USD", "USD"],
        ])}
        {field("language", t("common.language"), [
          ["en", "English"],
          ["es", "Español"],
        ])}
      </div>
      <button type="submit" className="button sea-green" disabled={saving}>
        {saving ? t("preferences.saving") : t("preferences.save")}
      </button>
      {failed && (
        <p className="field-error" role="alert">
          {t("preferences.saveError")}
        </p>
      )}
    </form>
  );
}
