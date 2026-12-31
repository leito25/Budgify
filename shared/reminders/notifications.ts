/** The phone's scheduled reminders, through Capacitor's local notifications. */
import { LocalNotifications } from "@capacitor/local-notifications";
import {
  reminderText,
  upcomingReminders,
  type Reminder,
} from "../domain/reminders";
import { translate, type Language } from "../i18n";

const CHANNEL = "payment-reminders";

/** What each scheduled reminder remembers about itself. */
interface Tag {
  /** The account and workspace it was scheduled for. */
  owner: string;
  day: string;
}

interface Scheduled extends Tag {
  id: number;
}

/** Includes reminders already delivered and not yet dismissed. */
async function scheduled(): Promise<Scheduled[]> {
  const { notifications } = await LocalNotifications.getPending();
  return notifications.map(({ id, extra }) => ({
    id,
    owner: String(extra?.owner),
    day: String(extra?.day),
  }));
}

/** Cancels them and takes any that were delivered off the screen. */
async function remove(reminders: Scheduled[]): Promise<void> {
  if (reminders.length === 0) return;
  const ids = reminders.map(({ id }) => id);
  await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) });
  await LocalNotifications.removeDeliveredNotificationsById({ ids });
}

export async function removeAllReminders(): Promise<void> {
  await remove(await scheduled());
  await LocalNotifications.removeAllDeliveredNotifications();
}

export async function removeRemindersUnless(
  keep: (owner: string) => boolean,
): Promise<void> {
  await remove((await scheduled()).filter(({ owner }) => !keep(owner)));
}

/** False until the first reminder creates the category. */
async function isCategoryOff(): Promise<boolean> {
  const { channels } = await LocalNotifications.listChannels();
  return channels.some(
    ({ id, importance }) => id === CHANNEL && importance === 0,
  );
}

/** Android has a permission, a switch for the app and one for each category. */
export async function canRemind(): Promise<boolean> {
  const { display } = await LocalNotifications.checkPermissions();
  if (display !== "granted") return false;
  if (!(await LocalNotifications.areEnabled()).value) return false;
  return !(await isCategoryOff());
}

export async function askToRemind(): Promise<boolean> {
  await LocalNotifications.requestPermissions();
  return canRemind();
}

export async function replaceReminders({
  owner,
  wanted,
  language,
  isCurrent,
}: {
  owner: string;
  wanted: Reminder[];
  language: Language;
  /** False once the sign-in, workspace or records have changed. */
  isCurrent: () => boolean;
}): Promise<void> {
  const byId = new Map(wanted.map((reminder) => [reminder.id, reminder]));
  const before = await scheduled();
  const now = new Date();
  const next = upcomingReminders(wanted, now);
  const replaced = new Set(next.map(({ id }) => id));
  // One that is due and still unpaid may not have been delivered yet.
  const stillDue = ({ id, day, owner: its }: Scheduled) => {
    const reminder = byId.get(id);
    return its === owner && reminder?.day === day && reminder.at <= now;
  };
  if (!isCurrent()) return;
  await remove(before.filter((old) => !replaced.has(old.id) && !stillDue(old)));
  if (next.length === 0) return;
  await LocalNotifications.createChannel({
    id: CHANNEL,
    name: translate(language, "reminders.title"),
    importance: 3,
    visibility: 0, // private: details are hidden when the lock screen says so
  });
  if (!isCurrent()) return;
  await LocalNotifications.schedule({
    notifications: next
      // A time already past would be shown at once.
      .filter(({ at }) => at > new Date())
      .map((reminder) => ({
        id: reminder.id,
        ...reminderText(reminder, language),
        channelId: CHANNEL,
        // Exact alarms need another permission, and late delivery is fine.
        schedule: { at: reminder.at, allowWhileIdle: true },
        isExactNotification: false,
        extra: { owner, day: reminder.day } satisfies Tag,
      })),
  });
}
