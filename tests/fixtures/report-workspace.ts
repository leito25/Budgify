import type { ReportSource } from "../../shared/domain/loans-income-report";
import type { IncomeEntry, Payment } from "../../shared/domain/types";
import { makeLoan } from "./loans";

export const REPORT_DATE = "2026-11-23";

const flat = {
  rate: 0.01,
  interestType: "simple",
  principalMinor: 90_000,
  termMonths: 3,
} as const;

function payment(loanId: string, installmentIndex: number): Payment {
  return {
    loanId,
    installmentIndex,
    paidDate: "2026-10-01",
    scheduledAmountMinor: 30_900,
    penaltyMinor: 0,
    totalPaidMinor: 30_900,
  };
}

function income(
  id: string,
  amountMinor: number,
  frequency: IncomeEntry["frequency"],
): IncomeEntry {
  return {
    id,
    source: id,
    description: "",
    amountMinor,
    dateReceived: REPORT_DATE,
    frequency,
  };
}

/** One overdue loan with a paid installment, one upcoming and one paid off. */
export function reportSource(): ReportSource {
  return {
    baseCurrency: "USD",
    loans: [
      makeLoan({
        ...flat,
        id: "late",
        name: "Late",
        firstDueDate: "2026-10-01",
      }),
      makeLoan({
        ...flat,
        id: "next",
        name: "Next",
        firstDueDate: "2026-11-28",
      }),
      makeLoan({
        ...flat,
        id: "done",
        name: "Done",
        firstDueDate: "2026-08-01",
      }),
    ],
    payments: [
      payment("late", 1),
      payment("done", 1),
      payment("done", 2),
      payment("done", 3),
    ],
    income: [
      income("Salary", 200_000, "recurring"),
      income("Bonus", 50_000, "one_time"),
    ],
  };
}
