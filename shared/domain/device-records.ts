/**
 * The Personal records that earlier versions saved on this device: which of them
 * a person can copy to their account, and which to remove afterwards.
 */
import { parseDateOnly } from "./dates";
import { convertMinorUnits } from "./money";
import type { Currency, IncomeEntry, Loan, Payment, Workspace } from "./types";

export interface DeviceRecords {
  baseCurrency: Currency;
  loans: Loan[];
  payments: Payment[];
  income: IncomeEntry[];
}

export interface CopyPayload {
  copyId: string;
  baseCurrency: Currency;
  loans: Loan[];
  payments: Payment[];
  income: Omit<IncomeEntry, "id">[];
}

/** A copy saved before it is sent, so a retry sends exactly the same. */
export interface PendingCopy {
  owner: string;
  /** The device's records as they were, to know what may be removed. */
  sent: DeviceRecords;
  payload: CopyPayload;
}

// The samples every earlier version seeded. `dueAfter` is days from the seeding day.
const SAMPLE_LOANS = [
  {
    id: "personal-grocery",
    name: "Grocery installment",
    principalMinor: 270_000,
    termMonths: 3,
    rate: 0.18,
    interestType: "simple",
    dueAfter: -10,
  },
  {
    id: "personal-microloan",
    name: "Personal microloan",
    principalMinor: 550_000,
    termMonths: 8,
    rate: 0.24,
    interestType: "compound",
    dueAfter: 10,
  },
] as const;

const SAMPLE_INCOME = [
  {
    id: "personal-salary",
    source: "Monthly salary",
    amountMinor: 480_000,
    frequency: "recurring",
  },
  {
    id: "personal-one-time",
    source: "One-time bonus",
    amountMinor: 75_000,
    frequency: "one_time",
  },
] as const;

const close = (left: number, right: number) => Math.abs(left - right) < 1e-9;

function isUntouchedLoan(loan: Loan, payments: Payment[]): boolean {
  const sample = SAMPLE_LOANS.find((item) => item.id === loan.id);
  return (
    sample !== undefined &&
    loan.name === sample.name &&
    loan.description === "" &&
    loan.principalMinor === sample.principalMinor &&
    loan.termMonths === sample.termMonths &&
    close(loan.rate, sample.rate) &&
    loan.rateBasis === "apr" &&
    loan.interestType === sample.interestType &&
    close(loan.penaltyRateAnnual, 0.12) &&
    loan.firstDueDate === loan.createdAt &&
    !payments.some((payment) => payment.loanId === loan.id)
  );
}

/** A sample loan keeps `createdAt` through edits, which gives the day of seeding. */
function seedingDay(loans: Loan[]): string | null {
  for (const sample of SAMPLE_LOANS) {
    const loan = loans.find((item) => item.id === sample.id);
    if (!loan) continue;
    const day = parseDateOnly(loan.createdAt);
    day.setUTCDate(day.getUTCDate() - sample.dueAfter);
    return day.toISOString().slice(0, 10);
  }
  return null;
}

function isUntouchedIncome(entry: IncomeEntry, seeded: string | null): boolean {
  const sample = SAMPLE_INCOME.find((item) => item.id === entry.id);
  return (
    sample !== undefined &&
    entry.source === sample.source &&
    entry.description === "" &&
    entry.amountMinor === sample.amountMinor &&
    entry.frequency === sample.frequency &&
    (seeded === null || entry.dateReceived === seeded)
  );
}

/** The records the person entered or changed. */
export function countedRecords(workspace: Workspace): DeviceRecords {
  const { baseCurrency, payments } = workspace;
  const seeded = seedingDay(workspace.loans);
  const loans = workspace.loans.filter(
    (loan) => !isUntouchedLoan(loan, payments),
  );
  return {
    baseCurrency,
    loans,
    payments: payments.filter((payment) =>
      loans.some((loan) => loan.id === payment.loanId),
    ),
    income: workspace.income.filter(
      (entry) => !isUntouchedIncome(entry, seeded),
    ),
  };
}

export function hasRecords({ loans, income }: DeviceRecords): boolean {
  return loans.length + income.length > 0;
}

export function dropUntouchedSamples(workspace: Workspace): Workspace {
  const counted = countedRecords(workspace);
  // A changed sample income is only known as changed while a sample loan dates it.
  const needsDate = counted.income.some((entry) =>
    SAMPLE_INCOME.some((sample) => sample.id === entry.id),
  );
  const seeded = seedingDay(workspace.loans);
  return {
    ...workspace,
    loans: needsDate ? workspace.loans : counted.loans,
    income: workspace.income.filter(
      (entry) => !isUntouchedIncome(entry, seeded),
    ),
  };
}

const fingerprint = (record: object) =>
  JSON.stringify(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Removes the records that are still as they were sent, then untouched samples. */
export function removeCopied(
  workspace: Workspace,
  sent: DeviceRecords,
): Workspace {
  const copied = new Set(
    [...sent.loans, ...sent.payments, ...sent.income].map(fingerprint),
  );
  const unchanged = (record: object) => copied.has(fingerprint(record));
  // A loan stays whole if it, or any of its payments, is new or different.
  const kept = new Set([
    ...workspace.loans
      .filter((loan) => !unchanged(loan))
      .map((loan) => loan.id),
    ...workspace.payments
      .filter((payment) => !unchanged(payment))
      .map((payment) => payment.loanId),
  ]);
  return dropUntouchedSamples({
    ...workspace,
    loans: workspace.loans.filter((loan) => kept.has(loan.id)),
    payments: workspace.payments.filter((payment) => kept.has(payment.loanId)),
    income: workspace.income.filter((entry) => !unchanged(entry)),
  });
}

export function buildCopy(
  records: DeviceRecords,
  {
    copyId,
    currency,
    rate,
  }: { copyId: string; currency: Currency; rate: number },
): CopyPayload {
  const same = records.baseCurrency === currency;
  const convert = (amount: number) =>
    convertMinorUnits(amount, records.baseCurrency, currency, same ? 1 : rate);
  // The server needs an amount above zero, which rounding could take away.
  const positive = (amount: number) => Math.max(1, convert(amount));
  return {
    copyId,
    baseCurrency: currency,
    loans: records.loans.map((loan) => ({
      ...loan,
      principalMinor: positive(loan.principalMinor),
      createdAt: loan.createdAt.slice(0, 10),
    })),
    payments: records.payments.map((payment) => {
      const scheduledAmountMinor = convert(payment.scheduledAmountMinor);
      const penaltyMinor = convert(payment.penaltyMinor);
      return {
        ...payment,
        scheduledAmountMinor,
        penaltyMinor,
        totalPaidMinor: scheduledAmountMinor + penaltyMinor,
      };
    }),
    income: records.income.map((entry) => {
      // The server gives each copied entry its own id.
      const sent: Omit<IncomeEntry, "id"> & { id?: string } = {
        ...entry,
        amountMinor: positive(entry.amountMinor),
      };
      delete sent.id;
      return sent;
    }),
  };
}
