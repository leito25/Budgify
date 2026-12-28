/** Which payment reminders are owed, and what they say. */
import { formatLocaleDate, translate, type Language } from "../i18n";
import { parseDateOnly } from "./dates";
import { generateSchedule } from "./schedule";
import type { Currency, Loan, Payment } from "./types";

/** Android limits how many alarms an app may hold. */
export const REMINDER_LIMIT = 400;
/** Three days before the due date, and on it. */
export const DAYS_BEFORE = [3, 0];
const HOUR = 9;

export interface Reminder {
  id: number;
  loanName: string;
  dueDate: string;
  /** The date it is for, which does not move with the time zone. */
  day: string;
  /** 9:00 local time on that date. */
  at: Date;
}

/** The same number every time for a loan, installment and kind (FNV-1a, 31 bits). */
export function reminderId(
  loanId: string,
  installmentIndex: number,
  daysBefore: number,
): number {
  let hash = 0x811c9dc5;
  for (const character of `${loanId}/${installmentIndex}/${daysBefore}`) {
    hash ^= character.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 1 || 1;
}

function reminderTime(dueDate: string, daysBefore: number) {
  const date = parseDateOnly(dueDate);
  date.setUTCDate(date.getUTCDate() - daysBefore);
  return {
    day: date.toISOString().slice(0, 10),
    at: new Date(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
      HOUR,
    ),
  };
}

/** Every reminder of every unpaid installment, including times already past. */
export function unpaidReminders(
  loans: Loan[],
  payments: Payment[],
  currency: Currency,
): Reminder[] {
  return loans.flatMap((loan) => {
    const paid = new Set(
      payments
        .filter((payment) => payment.loanId === loan.id)
        .map((payment) => payment.installmentIndex),
    );
    return generateSchedule(loan, currency)
      .filter((installment) => !paid.has(installment.index))
      .flatMap(({ index, dueDate }) =>
        DAYS_BEFORE.map((daysBefore) => ({
          id: reminderId(loan.id, index, daysBefore),
          loanName: loan.name,
          dueDate,
          ...reminderTime(dueDate, daysBefore),
        })),
      );
  });
}

/** The soonest reminders still to come. */
export function upcomingReminders(all: Reminder[], now: Date): Reminder[] {
  return all
    .filter((reminder) => reminder.at > now)
    .sort((left, right) => left.at.getTime() - right.at.getTime())
    .slice(0, REMINDER_LIMIT);
}

/** The loan name and due date. Never an amount: it can show on a lock screen. */
export function reminderText(reminder: Reminder, language: Language) {
  return {
    title: reminder.loanName,
    body: translate(language, "reminders.body").replace(
      "{date}",
      formatLocaleDate(reminder.dueDate, language),
    ),
  };
}
