import type {
  Currency,
  IncomeEntry,
  Loan,
  Workspace,
} from "../../shared/domain/types";

/** The day an earlier version set the device up, so sample dates hang from it. */
export const SEEDED = "2026-10-01";

function sampleLoan(
  id: string,
  name: string,
  principalMinor: number,
  termMonths: number,
  firstDueDate: string,
  rate: number,
  interestType: Loan["interestType"],
): Loan {
  return {
    id,
    name,
    description: "",
    principalMinor,
    termMonths,
    rate,
    rateBasis: "apr",
    interestType,
    penaltyRateAnnual: 0.12,
    firstDueDate,
    createdAt: firstDueDate,
  };
}

const sampleIncome = (
  id: string,
  source: string,
  amountMinor: number,
  frequency: IncomeEntry["frequency"],
): IncomeEntry => ({
  id,
  source,
  description: "",
  amountMinor,
  dateReceived: SEEDED,
  frequency,
});

/** Personal records as earlier versions seeded them, untouched. */
export function earlierSamples(baseCurrency: Currency = "USD"): Workspace {
  return {
    mode: "personal",
    region: baseCurrency === "COP" ? "CO" : "US",
    baseCurrency,
    displayCurrency: baseCurrency,
    membershipUpgraded: false,
    loans: [
      sampleLoan(
        "personal-grocery",
        "Grocery installment",
        270_000,
        3,
        "2026-09-21",
        0.18,
        "simple",
      ),
      sampleLoan(
        "personal-microloan",
        "Personal microloan",
        550_000,
        8,
        "2026-10-11",
        0.24,
        "compound",
      ),
    ],
    payments: [],
    income: [
      sampleIncome("personal-salary", "Monthly salary", 480_000, "recurring"),
      sampleIncome("personal-one-time", "One-time bonus", 75_000, "one_time"),
    ],
  };
}

export const OWN_LOAN: Loan = {
  id: "own-loan",
  name: "Sewing machine",
  description: "",
  principalMinor: 120_000,
  termMonths: 6,
  rate: 0.1,
  rateBasis: "apr",
  interestType: "compound",
  penaltyRateAnnual: 0.1,
  firstDueDate: "2026-12-05",
  createdAt: "2026-11-05",
};

export const OWN_INCOME: IncomeEntry = {
  id: "own-income",
  source: "Stall sales",
  description: "",
  amountMinor: 90_000,
  dateReceived: "2026-11-10",
  frequency: "recurring",
};

/** A device with untouched samples, one loan with a payment and one income entry. */
export function usedDevice(baseCurrency: Currency = "USD"): Workspace {
  const samples = earlierSamples(baseCurrency);
  return {
    ...samples,
    loans: [...samples.loans, OWN_LOAN],
    payments: [
      {
        loanId: OWN_LOAN.id,
        installmentIndex: 1,
        paidDate: "2026-11-20",
        scheduledAmountMinor: 20_500,
        penaltyMinor: 100,
        totalPaidMinor: 20_600,
      },
    ],
    income: [...samples.income, OWN_INCOME],
  };
}
