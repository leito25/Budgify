import { describe, expect, it } from "vitest";
import { aggregateWorkspace } from "../../shared/domain/aggregates";
import { buildLoansIncomeReport } from "../../shared/domain/loans-income-report";
import { REPORT_DATE, reportSource } from "../fixtures/report-workspace";

const build = (source = reportSource()) =>
  buildLoansIncomeReport(source, REPORT_DATE);

// Late: installment 2 was due 2026-11-01, 17 days past grace, at 12% a year.
const LATE_INTEREST = Math.round((30_900 * 0.12 * 17) / 365);

describe("loans and income report", () => {
  it("separates active and paid-off loans", () => {
    const report = build();
    expect(report.activeLoans.map((loan) => loan.name)).toEqual([
      "Late",
      "Next",
    ]);
    expect(report.paidLoans.map((loan) => loan.name)).toEqual(["Done"]);
    expect(report.activeLoans[0]).toMatchObject({
      status: "Overdue",
      principalMinor: 90_000,
      remainingPrincipalMinor: 60_000,
      nextDueDate: "2026-11-01",
    });
  });

  it("adds principal, scheduled and late interest into total active debt", () => {
    const { summary } = build();
    expect(summary.principalRemainingMinor).toBe(150_000);
    expect(summary.interestRemainingMinor).toBe(4_500);
    expect(summary.lateInterestMinor).toBe(LATE_INTEREST);
    expect(summary.totalActiveDebtMinor).toBe(154_500 + LATE_INTEREST);
  });

  it("counts this month's and overdue installments, without late interest", () => {
    expect(build().summary.monthlyObligationsMinor).toBe(2 * 30_900);
  });

  it("keeps one-time income out of the net balance and debt-to-income", () => {
    const report = build();
    expect(report.recurringIncome.map((entry) => entry.source)).toEqual([
      "Salary",
    ]);
    expect(report.oneTimeIncome.map((entry) => entry.source)).toEqual([
      "Bonus",
    ]);
    expect(report.summary.oneTimeIncomeMinor).toBe(50_000);
    expect(report.summary.monthlyNetBalanceMinor).toBe(200_000 - 61_800);
    expect(report.summary.debtToIncomePercent).toBeCloseTo(30.9);
  });

  it("can be negative, with no debt-to-income without recurring income", () => {
    const source = reportSource();
    source.income = source.income.filter((e) => e.frequency === "one_time");
    const { summary } = build(source);
    expect(summary.monthlyNetBalanceMinor).toBe(-61_800);
    expect(summary.debtToIncomePercent).toBeNull();
  });

  it("matches the Dashboard figures", () => {
    const { loans, payments, income, baseCurrency } = reportSource();
    const dashboard = aggregateWorkspace(
      loans,
      payments,
      income,
      baseCurrency,
      REPORT_DATE,
    );
    const { summary } = build();
    for (const key of [
      "principalRemainingMinor",
      "interestRemainingMinor",
      "monthlyObligationsMinor",
      "recurringIncomeMinor",
      "oneTimeIncomeMinor",
      "monthlyNetBalanceMinor",
      "debtToIncomePercent",
    ] as const)
      expect(summary[key]).toBe(dashboard[key]);
  });

  it("works for an empty workspace", () => {
    const report = build({
      baseCurrency: "COP",
      loans: [],
      payments: [],
      income: [],
    });
    expect(report.summary.totalActiveDebtMinor).toBe(0);
    expect(report.summary.debtToIncomePercent).toBeNull();
    expect([
      report.activeLoans,
      report.paidLoans,
      report.recurringIncome,
      report.oneTimeIncome,
    ]).toEqual([[], [], [], []]);
  });
});
