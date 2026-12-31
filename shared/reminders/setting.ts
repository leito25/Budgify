/** Each account's reminder choice, kept on this phone only. */
const KEY = "budgify-reminders";

function accountsWithReminders(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

export function isReminderOn(accountId: string): boolean {
  return accountsWithReminders().includes(accountId);
}

/** Throws if the phone refuses the write. */
export function saveReminderChoice(accountId: string, on: boolean): void {
  const others = accountsWithReminders().filter((id) => id !== accountId);
  localStorage.setItem(
    KEY,
    JSON.stringify(on ? [...others, accountId] : others),
  );
}
