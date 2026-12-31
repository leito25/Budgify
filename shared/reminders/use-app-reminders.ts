/** Turns what the app knows about the sign-in and its records into reminders. */
import type { PreferencesHandle } from "../api/use-preferences";
import type { PreferencesStore } from "../api/preferences-store";
import type { Session } from "../auth/supabase-auth";
import type { Workspace } from "../domain/types";
import type { Language } from "../i18n";
import { useReminders, type ReminderSource } from "./use-reminders";

interface AppState {
  /** False while the sign-in is loading or could not be loaded. */
  authReady: boolean;
  session: Session | null;
  preferences: PreferencesHandle;
  preferencesStore: PreferencesStore | null;
  /** The locked workspace's records, or null unless they are freshly loaded. */
  records: Workspace | null;
  language: Language;
  isCurrent: () => boolean;
  /** Fetches the shared records again. */
  refreshRecords: () => void;
}

function workspaceOf({
  session,
  preferences,
}: Pick<AppState, "session" | "preferences">): ReminderSource["workspace"] {
  if (session?.workspace) return session.workspace;
  return preferences.status === "none" ? "none" : null;
}

export function useAppReminders(app: AppState) {
  const { session, records, preferences } = app;
  const signedIn = session ? "signedIn" : "signedOut";

  /** A workspace saved on another device takes effect now. */
  function checkWorkspace() {
    app.preferencesStore
      ?.get()
      .then((saved) => {
        if (app.isCurrent() && saved?.workspace !== session?.workspace)
          preferences.reload();
      })
      .catch(() => undefined); // offline: checked again next time
  }

  return useReminders(
    {
      signIn: app.authReady ? signedIn : "unknown",
      accountId: session?.user.id ?? null,
      workspace: workspaceOf(app),
      records: records && {
        loans: records.loans,
        payments: records.payments,
        baseCurrency: records.baseCurrency,
        language: app.language,
      },
      isCurrent: app.isCurrent,
    },
    () => {
      app.refreshRecords();
      checkWorkspace();
    },
  );
}
