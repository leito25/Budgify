import type { CopyPayload } from "../domain/device-records";
import type { SearchResult } from "../search/remote-search";
import type {
  Currency,
  IncomeEntry,
  Loan,
  Payment,
  Region,
} from "../domain/types";
import type { ApiClient } from "./client";

/** One workspace's records, as the server holds them. */
export interface RecordsData {
  /** Only Small Business has one; Personal keeps the device's. */
  region?: Region;
  baseCurrency: Currency;
  loans: Loan[];
  payments: Payment[];
  income: IncomeEntry[];
}

type LoanFields = Omit<
  Loan,
  "id" | "createdAt" | "addedBy" | "addedAt" | "changedBy" | "changedAt"
>;
type IncomeFields = Omit<
  IncomeEntry,
  "id" | "addedBy" | "addedAt" | "changedBy" | "changedAt"
>;

function loanFields(loan: Loan): LoanFields {
  return {
    name: loan.name,
    description: loan.description,
    principalMinor: loan.principalMinor,
    termMonths: loan.termMonths,
    rate: loan.rate,
    rateBasis: loan.rateBasis,
    interestType: loan.interestType,
    penaltyRateAnnual: loan.penaltyRateAnnual,
    firstDueDate: loan.firstDueDate,
  };
}

function incomeFields(entry: IncomeEntry): IncomeFields {
  return {
    source: entry.source,
    description: entry.description,
    amountMinor: entry.amountMinor,
    dateReceived: entry.dateReceived,
    frequency: entry.frequency,
  };
}

// The server stamps a full time; the app only needs the day.
function withCreatedDay(loan: Loan): Loan {
  return { ...loan, createdAt: loan.createdAt.slice(0, 10) };
}

/** Where a workspace's routes are. */
export interface RecordsPaths {
  records: string;
  root: string;
}

export const BUSINESS_PATHS: RecordsPaths = {
  records: "/api/workspace",
  root: "/api",
};
export const PERSONAL_PATHS: RecordsPaths = {
  records: "/api/personal",
  root: "/api/personal",
};

function withCreatedDays(data: RecordsData): RecordsData {
  return { ...data, loans: data.loans.map(withCreatedDay) };
}

/** Reads and writes a workspace's records. Every call returns what was saved. */
export class RecordsStore {
  constructor(
    protected readonly client: ApiClient,
    private readonly paths: RecordsPaths,
  ) {}

  async load(): Promise<RecordsData> {
    return withCreatedDays(
      await this.client.request<RecordsData>("GET", this.paths.records),
    );
  }

  /** Searched on the server, so it matches the same way everywhere. */
  search(text: string): Promise<SearchResult[]> {
    const query = text.trim();
    if (!query) return Promise.resolve([]);
    return this.client.request(
      "GET",
      `${this.paths.root}/search?q=${encodeURIComponent(query)}`,
    );
  }

  async createLoan(loan: Loan): Promise<Loan> {
    return withCreatedDay(
      await this.client.request<Loan>(
        "POST",
        `${this.paths.root}/loans`,
        loanFields(loan),
      ),
    );
  }

  async updateLoan(loan: Loan): Promise<Loan> {
    return withCreatedDay(
      await this.client.request<Loan>(
        "PUT",
        `${this.paths.root}/loans/${loan.id}`,
        loanFields(loan),
      ),
    );
  }

  deleteLoan(loanId: string): Promise<void> {
    return this.client.request("DELETE", `${this.paths.root}/loans/${loanId}`);
  }

  settle(payment: Payment): Promise<Payment> {
    return this.client.request<Payment>(
      "POST",
      `${this.paths.root}/loans/${payment.loanId}/payments`,
      {
        installmentIndex: payment.installmentIndex,
        paidDate: payment.paidDate,
        scheduledAmountMinor: payment.scheduledAmountMinor,
        penaltyMinor: payment.penaltyMinor,
        totalPaidMinor: payment.totalPaidMinor,
      },
    );
  }

  createIncome(entry: IncomeEntry): Promise<IncomeEntry> {
    return this.client.request(
      "POST",
      `${this.paths.root}/income`,
      incomeFields(entry),
    );
  }

  updateIncome(entry: IncomeEntry): Promise<IncomeEntry> {
    return this.client.request(
      "PUT",
      `${this.paths.root}/income/${entry.id}`,
      incomeFields(entry),
    );
  }

  deleteIncome(entryId: string): Promise<void> {
    return this.client.request(
      "DELETE",
      `${this.paths.root}/income/${entryId}`,
    );
  }
}

/** The signed-in person's own records, with what only they can do. */
export class PersonalStore extends RecordsStore {
  constructor(
    client: ApiClient,
    /** The currency a workspace is created in, the first time. */
    private readonly deviceCurrency: () => Currency,
  ) {
    super(client, PERSONAL_PATHS);
  }

  override async load(): Promise<RecordsData> {
    const saved = await this.client.request<RecordsData | null>(
      "GET",
      PERSONAL_PATHS.records,
    );
    return withCreatedDays(
      saved ??
        (await this.client.request<RecordsData>(
          "POST",
          PERSONAL_PATHS.records,
          { baseCurrency: this.deviceCurrency() },
        )),
    );
  }

  /** Puts the samples back in place of the account's records. */
  async reset(): Promise<RecordsData> {
    return withCreatedDays(
      await this.client.request<RecordsData>("POST", "/api/personal/reset"),
    );
  }

  copy(payload: CopyPayload): Promise<void> {
    return this.client.request("POST", "/api/personal/copies", payload);
  }
}
