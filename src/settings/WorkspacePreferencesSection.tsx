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
  const [seen, setSeen] = useState(inUse);
  const shown = { ...inUse, ...edits };

  // A choice put in use elsewhere replaces any unsaved edit of it.
  const moved = Object.keys(changedPreferences(seen, inUse));
  if (moved.length > 0) {
    setSeen(inUse);
    setEdits(
      Object.fromEntries(
        Object.entries(edits).filter(([name]) => !moved.includes(name)),
      ),
    );
  }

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

  /** Choosing the value in use again is no longer an edit. */
  function choose(name: keyof Preferences, value: string) {
    const next = { ...edits, [name]: value };
    if (value === inUse[name]) delete next[name];
    setEdits(next);
    setFailed(false);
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
          choose(name, event.target.value);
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
          ["en", t("language.english")],
          ["es", t("language.spanish")],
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
