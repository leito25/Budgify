import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  REMINDER_LIMIT,
  reminderId,
  reminderText,
  unpaidReminders,
  upcomingReminders,
} from "../../shared/domain/reminders";
import type { Loan, Payment } from "../../shared/domain/types";

const loan = (changes: Partial<Loan> = {}): Loan => ({
  id: "loan-1",
  name: "Laptop",
  description: "",
  principalMinor: 123_456,
  termMonths: 1,
  rate: 0,
  rateBasis: "apr",
  interestType: "simple",
  penaltyRateAnnual: 0,
  firstDueDate: "2026-12-10",
  createdAt: "2026-11-01",
  ...changes,
});

const paid = (index: number): Payment => ({
  loanId: "loan-1",
  installmentIndex: index,
  paidDate: "2026-11-01",
  scheduledAmountMinor: 1,
  penaltyMinor: 0,
  totalPaidMinor: 1,
});

const local = (value: Date) => [
  value.getFullYear(),
  value.getMonth() + 1,
  value.getDate(),
  value.getHours(),
  value.getMinutes(),
];

beforeEach(() => vi.stubEnv("TZ", "America/New_York"));
afterEach(() => vi.unstubAllEnvs());

describe("payment reminders", () => {
  it("are at 9:00 local, 3 days before the due date and on it", () => {
    const [before, due] = unpaidReminders([loan()], [], "USD");

    expect(local(before.at)).toEqual([2026, 12, 7, 9, 0]);
    expect(local(due.at)).toEqual([2026, 12, 10, 9, 0]);
    expect([before.day, due.day]).toEqual(["2026-12-07", "2026-12-10"]);
  });

  it.each([
    ["a month", "2026-12-02", [2026, 11, 29]],
    ["a year", "2027-01-02", [2026, 12, 30]],
    ["spring forward", "2027-03-15", [2027, 3, 12]],
    ["autumn back", "2026-11-03", [2026, 10, 31]],
  ])("stay at 9:00 across %s", (_name, firstDueDate, expected) => {
    const [before] = unpaidReminders([loan({ firstDueDate })], [], "USD");

    expect(local(before.at)).toEqual([...expected, 9, 0]);
  });

  it("skip times already past", () => {
    const all = unpaidReminders([loan()], [], "USD");
    const at = (time: string) =>
      upcomingReminders(all, new Date(time)).map((one) => one.day);

    expect(at("2026-12-07T08:59:00")).toEqual(["2026-12-07", "2026-12-10"]);
    expect(at("2026-12-07T09:00:00")).toEqual(["2026-12-10"]);
    expect(at("2026-12-10T09:00:00")).toEqual([]);
  });

  it("skip paid installments and paid-off loans", () => {
    const two = loan({ termMonths: 2 });

    expect(
      unpaidReminders([two], [paid(1)], "USD").map((one) => one.dueDate),
    ).toEqual(["2027-01-10", "2027-01-10"]);
    expect(unpaidReminders([two], [paid(1), paid(2)], "USD")).toEqual([]);
  });

  it("keep only the soonest ones", () => {
    const loans = ["b", "a"].map((id, offset) =>
      loan({ id, termMonths: 150, firstDueDate: `2027-0${2 - offset}-10` }),
    );

    const soonest = upcomingReminders(
      unpaidReminders(loans, [], "USD"),
      new Date("2026-12-01T12:00:00"),
    );

    expect(soonest).toHaveLength(REMINDER_LIMIT);
    expect(soonest[0].day).toBe("2027-01-07");
    const times = soonest.map((one) => one.at.getTime());
    expect(times).toEqual([...times].sort((left, right) => left - right));
  });

  it("have the same id every time, and a different one for each", () => {
    expect(reminderId("loan-1", 1, 3)).toBe(reminderId("loan-1", 1, 3));
    const ids = Array.from({ length: 50 }, (_, n) => `loan-${n}`).flatMap(
      (id) =>
        Array.from({ length: 60 }, (_, index) =>
          [3, 0].map((kind) => reminderId(id, index + 1, kind)),
        ).flat(),
    );
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(Number.isInteger(id) && id > 0 && id <= 0x7fffffff).toBe(true);
    }
  });

  it.each([
    ["en", "Payment due Dec 10, 2026"],
    ["es", "Pago con vencimiento el 10/12/2026"],
  ] as const)(
    "say the loan and date, not the amount (%s)",
    (language, body) => {
      const [reminder] = unpaidReminders([loan()], [], "USD");

      const text = reminderText(reminder, language);

      expect(text).toEqual({ title: "Laptop", body });
      expect(`${text.title} ${text.body}`).not.toMatch(/1[.,]?234|\$|USD/);
    },
  );
});
