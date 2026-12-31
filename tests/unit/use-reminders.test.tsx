// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PreferencesStore } from "../../shared/api/preferences-store";
import type { PreferencesHandle } from "../../shared/api/use-preferences";
import type { Session } from "../../shared/auth/supabase-auth";
import type { Loan, Payment } from "../../shared/domain/types";
import { reminderId } from "../../shared/domain/reminders";
import {
  useReminders,
  type ReminderRecords,
  type ReminderSource,
} from "../../shared/reminders/use-reminders";
import { useAppReminders } from "../../shared/reminders/use-app-reminders";
import {
  isReminderOn,
  saveReminderChoice,
} from "../../shared/reminders/setting";

interface Pending {
  id: number;
  title: string;
  body: string;
  extra: { owner: string; day: string };
}

/** A phone: what is scheduled, and what Android allows. */
const phone = vi.hoisted(() => ({
  pending: new Map<number, unknown>(),
  permission: "granted",
  answer: "granted",
  enabled: true,
  channels: [] as { id: string; importance: number }[],
  onState: (() => {}) as (state: { isActive: boolean }) => void,
}));

vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => true,
}));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(async (_name, listener) => {
      phone.onState = listener;
      return { remove: async () => {} };
    }),
  },
}));
vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    checkPermissions: vi.fn(async () => ({ display: phone.permission })),
    requestPermissions: vi.fn(async () => {
      phone.permission = phone.answer;
      return { display: phone.permission };
    }),
    areEnabled: vi.fn(async () => ({ value: phone.enabled })),
    createChannel: vi.fn(async () => {}),
    listChannels: vi.fn(async () => ({ channels: phone.channels })),
    getPending: vi.fn(async () => ({
      notifications: [...phone.pending.values()],
    })),
    schedule: vi.fn(async ({ notifications }) => {
      for (const one of notifications) phone.pending.set(one.id, one);
    }),
    cancel: vi.fn(async ({ notifications }) => {
      for (const one of notifications) phone.pending.delete(one.id);
    }),
    removeDeliveredNotificationsById: vi.fn(async () => {}),
    removeAllDeliveredNotifications: vi.fn(async () => {}),
  },
}));

const { LocalNotifications } = await import("@capacitor/local-notifications");

const loan = (id: string, firstDueDate: string): Loan => ({
  id,
  name: `Loan ${id}`,
  description: "",
  principalMinor: 1000,
  termMonths: 1,
  rate: 0,
  rateBasis: "apr",
  interestType: "simple",
  penaltyRateAnnual: 0,
  firstDueDate,
  createdAt: "2026-11-01",
});

const records = (changes: Partial<ReminderRecords> = {}): ReminderRecords => ({
  loans: [loan("a", "2026-12-10"), loan("b", "2026-12-20")],
  payments: [],
  baseCurrency: "USD",
  language: "en",
  ...changes,
});

const signedIn = (changes: Partial<ReminderSource> = {}): ReminderSource => ({
  signIn: "signedIn",
  accountId: "ana",
  workspace: "personal",
  records: records(),
  isCurrent: () => true,
  ...changes,
});

/** Lets the queued updates run. */
const settle = () =>
  act(async () => {
    for (let turn = 0; turn < 5; turn += 1)
      await new Promise((resolve) => setTimeout(resolve));
  });

const onResume = vi.fn();

async function start(source = signedIn()) {
  const view = renderHook(
    (props: ReminderSource) => useReminders(props, onResume),
    { initialProps: source },
  );
  await settle();
  return {
    ...view,
    async change(next: ReminderSource) {
      view.rerender(next);
      await settle();
    },
  };
}

const scheduled = () => [...phone.pending.values()] as Pending[];
const titles = () => scheduled().map((one) => one.title);
const owners = () => new Set(scheduled().map((one) => one.extra.owner));

async function resume() {
  act(() => phone.onState({ isActive: true }));
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-23T12:00:00"));
  localStorage.clear();
  phone.pending.clear();
  Object.assign(phone, {
    permission: "granted",
    answer: "granted",
    enabled: true,
    channels: [],
  });
  saveReminderChoice("ana", true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("reminders", () => {
  it("are set for each unpaid installment, without exact alarms", async () => {
    await start();

    expect(titles().sort()).toEqual(["Loan a", "Loan a", "Loan b", "Loan b"]);
    expect(owners()).toEqual(new Set(["ana:personal"]));
    for (const one of scheduled()) {
      expect(one).toMatchObject({ isExactNotification: false });
    }
  });

  it("ask for permission only when turned on", async () => {
    saveReminderChoice("ana", false);
    phone.permission = "prompt";
    const view = await start();
    expect(LocalNotifications.requestPermissions).not.toHaveBeenCalled();
    expect(view.result.current).toMatchObject({ on: false, blocked: false });

    await act(() => view.result.current.turn(true));
    await settle();

    expect(LocalNotifications.requestPermissions).toHaveBeenCalledOnce();
    expect(view.result.current).toMatchObject({ on: true, blocked: false });
    expect(scheduled()).toHaveLength(4);
  });

  it("show as blocked and stay off when permission is refused", async () => {
    saveReminderChoice("ana", false);
    phone.permission = "prompt";
    phone.answer = "denied";
    const view = await start();

    await act(() => view.result.current.turn(true));
    await settle();

    expect(view.result.current).toMatchObject({ on: false, blocked: true });
    expect(isReminderOn("ana")).toBe(false);
    expect(LocalNotifications.schedule).not.toHaveBeenCalled();
  });

  it.each([
    ["permission", { permission: "denied" }],
    ["notifications", { enabled: false }],
    [
      "the reminders category",
      { channels: [{ id: "payment-reminders", importance: 0 }] },
    ],
  ])("are removed when %s is blocked later", async (_name, blocked) => {
    const view = await start();

    Object.assign(phone, blocked);
    await resume();

    expect(view.result.current).toMatchObject({ on: false, blocked: true });
    expect(scheduled()).toEqual([]);
    expect(isReminderOn("ana")).toBe(true);
  });

  it("come back once the category is allowed again", async () => {
    phone.channels = [{ id: "payment-reminders", importance: 0 }];
    const view = await start();
    expect(view.result.current).toMatchObject({ on: false, blocked: true });
    expect(scheduled()).toEqual([]);

    phone.channels = [{ id: "payment-reminders", importance: 3 }];
    await resume();

    expect(view.result.current).toMatchObject({ on: true, blocked: false });
    expect(scheduled()).toHaveLength(4);
  });

  it("are not stopped by another category being off", async () => {
    phone.channels = [{ id: "default", importance: 0 }];

    await start();

    expect(scheduled()).toHaveLength(4);
  });

  it("go when an installment is settled or its loan deleted", async () => {
    const view = await start();
    const payment = {
      loanId: "a",
      installmentIndex: 1,
    } as Payment;

    await view.change(signedIn({ records: records({ payments: [payment] }) }));
    expect(titles()).toEqual(["Loan b", "Loan b"]);
    expect(
      LocalNotifications.removeDeliveredNotificationsById,
    ).toHaveBeenCalled();

    await view.change(signedIn({ records: records({ loans: [] }) }));
    expect(scheduled()).toEqual([]);
  });

  it("follow the account's language", async () => {
    const view = await start();

    await view.change(signedIn({ records: records({ language: "es" }) }));

    expect(scheduled()[0].body).toMatch(/^Pago con vencimiento/);
    expect(scheduled()).toHaveLength(4);
  });

  it.each([
    ["turned off", "off"],
    ["signed out", "signedOut"],
  ])("are all removed when %s", async (_name, how) => {
    const view = await start();

    if (how === "off") await act(() => view.result.current.turn(false));
    else
      await view.change(
        signedIn({
          signIn: "signedOut",
          accountId: null,
          workspace: null,
          records: null,
        }),
      );
    await settle();

    expect(scheduled()).toEqual([]);
    expect(
      LocalNotifications.removeAllDeliveredNotifications,
    ).toHaveBeenCalled();
    expect(isReminderOn("ana")).toBe(how !== "off");
  });

  it.each([
    ["workspace", { workspace: "business" as const }],
    ["workspace left unset", { workspace: "none" as const }],
    ["account", { accountId: "sam", workspace: null }],
  ])("of another %s go before records load", async (_name, change) => {
    saveReminderChoice("sam", true);
    const view = await start();

    await view.change(signedIn({ ...change, records: null }));

    expect(scheduled()).toEqual([]);
  });

  it.each([
    ["the records fail to load", signedIn({ records: null })],
    [
      "the workspace is not yet known",
      signedIn({ workspace: null, records: null }),
    ],
    ["the sign-in is loading", signedIn({ signIn: "unknown", records: null })],
  ])("stay while %s", async (_name, source) => {
    const view = await start();

    await view.change(source);

    expect(scheduled()).toHaveLength(4);
  });

  it("keep one that is due but may not have been delivered", async () => {
    const view = await start();
    const dueNow = reminderId("a", 1, 3);
    vi.setSystemTime(new Date("2026-12-07T09:05:00"));
    vi.mocked(LocalNotifications.schedule).mockClear();

    await resume();

    expect(phone.pending.has(dueNow)).toBe(true);
    const [again] = vi.mocked(LocalNotifications.schedule).mock.calls[0];
    expect(again.notifications.map((one) => one.id)).not.toContain(dueNow);

    // Once its installment is paid it is no longer wanted.
    const payment = { loanId: "a", installmentIndex: 1 } as Payment;
    await view.change(signedIn({ records: records({ payments: [payment] }) }));
    expect(phone.pending.has(dueNow)).toBe(false);
  });

  it("drop a passed one when its date changes", async () => {
    const view = await start();
    vi.setSystemTime(new Date("2026-12-07T09:05:00"));

    await view.change(
      signedIn({ records: records({ loans: [loan("a", "2026-12-08")] }) }),
    );

    expect(scheduled().map((one) => one.extra.day)).toEqual(["2026-12-08"]);
  });

  it("are not written from a result that has gone stale", async () => {
    let current = true;
    vi.mocked(LocalNotifications.createChannel).mockImplementationOnce(
      async () => {
        current = false;
      },
    );

    await start(signedIn({ isCurrent: () => current }));

    expect(LocalNotifications.schedule).not.toHaveBeenCalled();
  });

  it("update one at a time, so the newest wins", async () => {
    let release = () => {};
    vi.mocked(LocalNotifications.getPending).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ notifications: [] });
        }),
    );
    const view = await start();

    view.rerender(signedIn({ signIn: "signedOut", accountId: null }));
    release();
    await settle();

    expect(scheduled()).toEqual([]);
    expect(LocalNotifications.schedule).not.toHaveBeenCalled();
  });

  it("carry on after the phone fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(LocalNotifications.getPending).mockRejectedValueOnce(
      new Error("no"),
    );
    const view = await start();

    await view.change(signedIn({ records: records() }));

    expect(warn).toHaveBeenCalledOnce();
    expect(scheduled()).toHaveLength(4);
  });

  it("follow the account's records, and stay when a load fails", async () => {
    const view = await start();
    const settled = {
      loanId: "a",
      installmentIndex: 1,
      paidDate: "2026-11-23",
      scheduledAmountMinor: 1000,
      penaltyMinor: 0,
      totalPaidMinor: 1000,
    };
    // Settled on another device, and seen at the next load.
    await view.change(signedIn({ records: records({ payments: [settled] }) }));
    expect(titles()).toEqual(["Loan b", "Loan b"]);

    await view.change(signedIn({ records: null }));

    expect(titles()).toEqual(["Loan b", "Loan b"]);
  });

  it("refresh on return to the front, only when on", async () => {
    const view = await start();
    await resume();
    act(() => phone.onState({ isActive: false }));
    expect(onResume).toHaveBeenCalledOnce();

    await act(() => view.result.current.turn(false));
    await resume();
    expect(onResume).toHaveBeenCalledOnce();
  });
});

describe("on return to the front", () => {
  async function open(saved: () => Promise<{ workspace: string } | null>) {
    const app = {
      refreshRecords: vi.fn(),
      reload: vi.fn(),
    };
    renderHook(() =>
      useAppReminders({
        authReady: true,
        session: { user: { id: "ana" }, workspace: "personal" } as Session,
        preferences: {
          status: "ready",
          reload: app.reload,
        } as unknown as PreferencesHandle,
        preferencesStore: { get: saved } as unknown as PreferencesStore,
        records: null,
        language: "en",
        isCurrent: () => true,
        refreshRecords: app.refreshRecords,
      }),
    );
    await settle();
    await resume();
    return app;
  }

  it.each([
    ["changed", async () => ({ workspace: "business" }), 1],
    ["the same", async () => ({ workspace: "personal" }), 0],
    ["unreachable", () => Promise.reject(new Error("offline")), 0],
  ])("refreshes, when the saved workspace is %s", async (_name, saved, n) => {
    const app = await open(saved);

    expect(app.refreshRecords).toHaveBeenCalledOnce();
    expect(app.reload).toHaveBeenCalledTimes(n);
  });
});
