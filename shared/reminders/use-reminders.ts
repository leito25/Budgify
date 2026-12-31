/** Keeps the phone's reminders in step with the signed-in account's loans. */
import { App } from "@capacitor/app";
import { useCallback, useEffect, useRef, useState } from "react";
import { unpaidReminders } from "../domain/reminders";
import type { Currency, Loan, Payment, WorkspaceMode } from "../domain/types";
import type { Language } from "../i18n";
import { isAndroidApp } from "../native/platform";
import {
  askToRemind,
  canRemind,
  removeAllReminders,
  removeRemindersUnless,
  replaceReminders,
} from "./notifications";
import { isReminderOn, saveReminderChoice } from "./setting";

export interface ReminderRecords {
  loans: Loan[];
  payments: Payment[];
  baseCurrency: Currency;
  language: Language;
}

export interface ReminderSource {
  /** "unknown" while the sign-in is loading or could not be loaded. */
  signIn: "unknown" | "signedOut" | "signedIn";
  accountId: string | null;
  /** "none" when the account has none saved; null until that is known. */
  workspace: WorkspaceMode | "none" | null;
  /** Freshly loaded records; null while loading or after a failure. */
  records: ReminderRecords | null;
  /** Asked again just before writing. */
  isCurrent: () => boolean;
}

export interface Reminders {
  on: boolean;
  blocked: boolean;
  turn: (on: boolean) => Promise<void>;
}

let queue: Promise<void> = Promise.resolve();

/** One update at a time, so an older one can't finish over a newer one. */
function enqueue(job: () => Promise<void>): void {
  queue = queue
    .then(job)
    .catch((error: unknown) =>
      console.warn("Reminders were not updated.", error),
    );
}

async function update(
  source: ReminderSource,
  isCurrent: () => boolean,
): Promise<void> {
  const { signIn, accountId, workspace, records } = source;
  if (!isCurrent() || signIn === "unknown") return;
  if (signIn === "signedOut" || !accountId) return removeAllReminders();
  if (!isReminderOn(accountId)) return removeAllReminders();
  const owner = `${accountId}:${workspace}`;
  // An earlier account's or workspace's go now, without waiting for records.
  await removeRemindersUnless((other) =>
    workspace ? other === owner : other.startsWith(`${accountId}:`),
  );
  if (!records || !workspace || !isCurrent()) return;
  if (!(await canRemind())) return removeAllReminders();
  await replaceReminders({
    owner,
    wanted: unpaidReminders(
      records.loans,
      records.payments,
      records.baseCurrency,
    ),
    language: records.language,
    isCurrent,
  });
}

/** Counts returns to the front, and calls `onResume` on each. */
function useResumes(onResume: () => void): number {
  const [resumes, setResumes] = useState(0);
  const latest = useRef(onResume);
  useEffect(() => {
    latest.current = onResume;
  });
  useEffect(() => {
    if (!isAndroidApp()) return;
    const listening = App.addListener("appStateChange", ({ isActive }) => {
      if (!isActive) return;
      setResumes((count) => count + 1);
      latest.current();
    });
    return () => void listening.then((handle) => handle.remove());
  }, []);
  return resumes;
}

export function useReminders(
  source: ReminderSource,
  onResume: () => void,
): Reminders {
  const { accountId } = source;
  const chosen = accountId !== null && isReminderOn(accountId);
  /** Null until Android has been asked. */
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [refusedFor, setRefusedFor] = useState<string | null>(null);
  const [, setChoices] = useState(0);
  const resumes = useResumes(() => {
    if (chosen) onResume();
  });

  useEffect(() => {
    if (!isAndroidApp()) return;
    void canRemind().then((can) => {
      setAllowed(can);
      if (can) setRefusedFor(null);
    });
  }, [resumes]);

  const generation = useRef(0);
  const latest = useRef(source);
  useEffect(() => {
    latest.current = source;
  });
  const { signIn, workspace, records } = source;
  const { loans, payments, baseCurrency, language } = records ?? {};
  useEffect(() => {
    if (!isAndroidApp()) return;
    const mine = (generation.current += 1);
    const asked = latest.current;
    enqueue(() =>
      update(asked, () => mine === generation.current && asked.isCurrent()),
    );
  }, [
    signIn,
    accountId,
    workspace,
    loans,
    payments,
    baseCurrency,
    language,
    chosen,
    allowed,
    resumes,
  ]);

  const turn = useCallback(
    async (on: boolean) => {
      if (!accountId) return;
      const can = on && (await askToRemind());
      if (on) setAllowed(can);
      setRefusedFor(on && !can ? accountId : null);
      saveReminderChoice(accountId, can);
      setChoices((count) => count + 1);
    },
    [accountId],
  );

  const blocked = refusedFor === accountId || (chosen && allowed === false);
  return {
    on: chosen && !blocked,
    blocked: accountId !== null && blocked,
    turn,
  };
}
