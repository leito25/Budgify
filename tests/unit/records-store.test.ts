import { describe, expect, it, vi } from "vitest";
import {
  BUSINESS_PATHS,
  PersonalStore,
  RecordsStore,
} from "../../shared/api/records-store";
import type { ApiClient } from "../../shared/api/client";
import type { IncomeEntry, Loan, Payment } from "../../shared/domain/types";
import { makeLoan } from "../fixtures/loans";

const ana = { id: "p1", name: "Ana Test", email: "ana@budgify.ng" };

function makeStore(answer: unknown = undefined) {
  const request = vi.fn(() => Promise.resolve(answer));
  const store = new RecordsStore(
    { request } as unknown as ApiClient,
    BUSINESS_PATHS,
  );
  return { store, request };
}

const savedLoan: Loan = {
  ...makeLoan({ id: "server-id" }),
  createdAt: "2026-11-23T12:00:00+00:00",
  addedBy: ana,
  addedAt: "2026-11-23T12:00:00+00:00",
  changedBy: ana,
  changedAt: "2026-11-23T12:00:00+00:00",
};

describe("records store", () => {
  it("maps the workspace the API returns to the app's shape", async () => {
    const { store, request } = makeStore({
      region: "CO",
      baseCurrency: "COP",
      loans: [savedLoan],
      payments: [],
      income: [],
    });
    const data = await store.load();
    expect(request).toHaveBeenCalledWith("GET", "/api/workspace");
    expect(data.region).toBe("CO");
    expect(data.baseCurrency).toBe("COP");
    expect(data.loans[0]).toMatchObject({
      id: "server-id",
      createdAt: "2026-11-23",
      addedBy: ana,
    });
  });

  it("creates a loan without sending its id or audit fields", async () => {
    const { store, request } = makeStore(savedLoan);
    const saved = await store.createLoan({ ...savedLoan, id: "local-id" });
    const [method, path, body] = request.mock.calls[0] as unknown as [
      string,
      string,
      Record<string, unknown>,
    ];
    expect([method, path]).toEqual(["POST", "/api/loans"]);
    expect(body).not.toHaveProperty("id");
    expect(body).not.toHaveProperty("addedBy");
    expect(body).toMatchObject({ name: "Test loan", principalMinor: 100_000 });
    expect(saved.id).toBe("server-id");
    expect(saved.createdAt).toBe("2026-11-23");
  });

  it("edits and deletes a loan by its id", async () => {
    const { store, request } = makeStore(savedLoan);
    await store.updateLoan(savedLoan);
    await store.deleteLoan("server-id");
    expect(request.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ["PUT", "/api/loans/server-id"],
      ["DELETE", "/api/loans/server-id"],
    ]);
  });

  it("settles an installment and returns the saved payment", async () => {
    const payment: Payment = {
      loanId: "server-id",
      installmentIndex: 2,
      paidDate: "2026-11-23",
      scheduledAmountMinor: 10,
      penaltyMinor: 1,
      totalPaidMinor: 11,
    };
    const saved = { ...payment, settledBy: ana };
    const { store, request } = makeStore(saved);
    expect(await store.settle(payment)).toEqual(saved);
    expect(request).toHaveBeenCalledWith(
      "POST",
      "/api/loans/server-id/payments",
      {
        installmentIndex: 2,
        paidDate: "2026-11-23",
        scheduledAmountMinor: 10,
        penaltyMinor: 1,
        totalPaidMinor: 11,
      },
    );
  });

  it("creates, edits and deletes income through the right routes", async () => {
    const entry: IncomeEntry = {
      id: "i1",
      source: "Sales",
      description: "",
      amountMinor: 5,
      dateReceived: "2026-11-01",
      frequency: "recurring",
    };
    const { store, request } = makeStore({ ...entry, addedBy: ana });
    expect((await store.createIncome(entry)).addedBy).toEqual(ana);
    await store.updateIncome(entry);
    await store.deleteIncome("i1");
    expect(request.mock.calls.map((call) => call.slice(0, 2))).toEqual([
      ["POST", "/api/income"],
      ["PUT", "/api/income/i1"],
      ["DELETE", "/api/income/i1"],
    ]);
  });

  it("passes failures on so the app can show them", async () => {
    const request = vi.fn(() => Promise.reject(new Error("down")));
    const store = new RecordsStore(
      { request } as unknown as ApiClient,
      BUSINESS_PATHS,
    );
    await expect(store.createLoan(savedLoan)).rejects.toThrow("down");
    await expect(store.load()).rejects.toThrow("down");
    await expect(store.deleteIncome("i1")).rejects.toThrow("down");
  });
});

describe("personal store", () => {
  const empty = {
    baseCurrency: "COP",
    loans: [],
    payments: [],
    income: [],
  };

  function personal(...answers: unknown[]) {
    const request = vi.fn(() => Promise.resolve(answers.shift()));
    const store = new PersonalStore(
      { request } as unknown as ApiClient,
      () => "COP",
    );
    const calls = () => request.mock.calls;
    return { store, calls };
  }

  it("creates the workspace in the device's currency on first load", async () => {
    const { store, calls } = personal(null, empty);

    expect(await store.load()).toEqual(empty);
    expect(calls()).toEqual([
      ["GET", "/api/personal"],
      ["POST", "/api/personal", { baseCurrency: "COP" }],
    ]);
  });

  it("only reads a workspace that exists", async () => {
    const { store, calls } = personal({ ...empty, loans: [savedLoan] });

    expect((await store.load()).loans[0].createdAt).toBe("2026-11-23");
    expect(calls()).toHaveLength(1);
  });

  it("uses the Personal routes", async () => {
    const { store, calls } = personal(savedLoan, undefined, [], empty);

    await store.createLoan(savedLoan);
    await store.deleteIncome("i1");
    await store.search(" car ");
    await store.reset();
    await store.copy({ ...empty, baseCurrency: "COP", copyId: "c1" });

    expect(calls().map((call) => call.slice(0, 2))).toEqual([
      ["POST", "/api/personal/loans"],
      ["DELETE", "/api/personal/income/i1"],
      ["GET", "/api/personal/search?q=car"],
      ["POST", "/api/personal/reset"],
      ["POST", "/api/personal/copies"],
    ]);
  });
});
