import { aggregateWorkspace, type WorkspaceAggregate } from "./aggregates";
import type {
  Currency,
  IncomeEntry,
  Loan,
  LoanStatus,
  Workspace,
} from "./types";

export type ReportSource = Pick<
  Workspace,
  "baseCurrency" | "loans" | "payments" | "income"
>;

export interface ReportLoan {
  id: string;
  name: string;
  description: string;
  status: LoanStatus;
  principalMinor: number;
  remainingPrincipalMinor: number;
  nextDueDate: string | null;
}

export interface ReportSummary {
  totalActiveDebtMinor: number;
  principalRemainingMinor: number;
  interestRemainingMinor: number;
  lateInterestMinor: number;
  monthlyObligationsMinor: number;
  recurringIncomeMinor: number;
  monthlyNetBalanceMinor: number;
  debtToIncomePercent: number | null;
  oneTimeIncomeMinor: number;
}

/** Every amount is in minor units of the base currency. */
export interface LoansIncomeReport {
  asOfDate: string;
  baseCurrency: Currency;
  summary: ReportSummary;
  activeLoans: ReportLoan[];
  paidLoans: ReportLoan[];
  recurringIncome: IncomeEntry[];
  oneTimeIncome: IncomeEntry[];
}

function reportLoan(loan: Loan, aggregate: WorkspaceAggregate): ReportLoan {
  const unpaid = aggregate.calendarEntries.filter(
    (entry) => entry.loanId === loan.id && entry.status !== "Paid",
  );
  return {
    id: loan.id,
    name: loan.name,
    description: loan.description,
    status: aggregate.loanStatuses[loan.id],
    principalMinor: loan.principalMinor,
    remainingPrincipalMinor: unpaid.reduce(
      (sum, entry) => sum + entry.installment.principalMinor,
      0,
    ),
    nextDueDate: unpaid[0]?.installment.dueDate ?? null,
  };
}

function summarize(aggregate: WorkspaceAggregate): ReportSummary {
  const lateInterestMinor = aggregate.calendarEntries
    .filter((entry) => entry.status !== "Paid")
    .reduce((sum, entry) => sum + entry.lateInterestMinor, 0);
  return {
    totalActiveDebtMinor:
      aggregate.principalRemainingMinor +
      aggregate.interestRemainingMinor +
      lateInterestMinor,
    principalRemainingMinor: aggregate.principalRemainingMinor,
    interestRemainingMinor: aggregate.interestRemainingMinor,
    lateInterestMinor,
    monthlyObligationsMinor: aggregate.monthlyObligationsMinor,
    recurringIncomeMinor: aggregate.recurringIncomeMinor,
    monthlyNetBalanceMinor: aggregate.monthlyNetBalanceMinor,
    debtToIncomePercent: aggregate.debtToIncomePercent,
    oneTimeIncomeMinor: aggregate.oneTimeIncomeMinor,
  };
}

export function buildLoansIncomeReport(
  { loans, payments, income, baseCurrency }: ReportSource,
  asOfDate: string,
): LoansIncomeReport {
  const aggregate = aggregateWorkspace(
    loans,
    payments,
    income,
    baseCurrency,
    asOfDate,
  );
  const rows = loans.map((loan) => reportLoan(loan, aggregate));
  return {
    asOfDate,
    baseCurrency,
    summary: summarize(aggregate),
    activeLoans: rows.filter((loan) => loan.status !== "Paid"),
    paidLoans: rows.filter((loan) => loan.status === "Paid"),
    recurringIncome: income.filter((entry) => entry.frequency === "recurring"),
    oneTimeIncome: income.filter((entry) => entry.frequency === "one_time"),
  };
}
