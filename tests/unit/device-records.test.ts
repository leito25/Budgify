import { describe, expect, it } from "vitest";
import {
  buildCopy,
  countedRecords,
  dropUntouchedSamples,
  hasRecords,
  removeCopied,
} from "../../shared/domain/device-records";
import type { Workspace } from "../../shared/domain/types";
import {
  earlierSamples,
  OWN_INCOME,
  OWN_LOAN,
  usedDevice,
} from "../fixtures/device-records";

const ids = (records: { id: string }[]) => records.map((record) => record.id);

function changed(change: (workspace: Workspace) => void) {
  const workspace = earlierSamples();
  change(workspace);
  return countedRecords(workspace);
}

describe("records that count", () => {
  it("ignores samples seeded on an earlier day and never touched", () => {
    const counted = countedRecords(earlierSamples());
    expect(hasRecords(counted)).toBe(false);
    expect(dropUntouchedSamples(earlierSamples())).toMatchObject({
      loans: [],
      income: [],
    });
  });

  it("counts added records with their payments", () => {
    const counted = countedRecords(usedDevice());
    expect(ids(counted.loans)).toEqual(["own-loan"]);
    expect(ids(counted.income)).toEqual(["own-income"]);
    expect(counted.payments).toHaveLength(1);
  });

  it("counts an edited sample and leaves its neighbours out", () => {
    const counted = changed((w) => (w.loans[0].name = "Food"));
    expect(ids(counted.loans)).toEqual(["personal-grocery"]);
    expect(counted.income).toEqual([]);
  });

  it("counts a sample whose first payment date moved", () => {
    const counted = changed((w) => (w.loans[1].firstDueDate = "2026-10-12"));
    expect(ids(counted.loans)).toEqual(["personal-microloan"]);
  });

  it("counts a settled sample", () => {
    const counted = changed((w) =>
      w.payments.push({
        loanId: "personal-grocery",
        installmentIndex: 1,
        paidDate: "2026-10-02",
        scheduledAmountMinor: 90_000,
        penaltyMinor: 0,
        totalPaidMinor: 90_000,
      }),
    );
    expect(ids(counted.loans)).toEqual(["personal-grocery"]);
    expect(counted.payments).toHaveLength(1);
  });

  it.each([
    ["amountMinor", 1],
    ["source", "Pay"],
    ["dateReceived", "2026-10-02"],
    ["description", "Net"],
  ] as const)("counts a sample income whose %s changed", (field, value) => {
    const counted = changed((w) =>
      Object.assign(w.income[0], { [field]: value }),
    );
    expect(ids(counted.income)).toEqual(["personal-salary"]);
  });

  it("keeps the seeding day while a changed sample income needs it", () => {
    const workspace = earlierSamples();
    workspace.income[0].dateReceived = "2026-10-02";

    const tidied = dropUntouchedSamples(workspace);

    expect(ids(countedRecords(tidied).income)).toEqual(["personal-salary"]);
  });
});

describe("the copy", () => {
  it("is sent as saved in the same currency", () => {
    const records = countedRecords(usedDevice());
    const payload = buildCopy(records, {
      copyId: "c1",
      currency: "USD",
      rate: 1,
    });
    expect(payload).toEqual({
      copyId: "c1",
      baseCurrency: "USD",
      loans: [OWN_LOAN],
      payments: records.payments,
      income: [{ ...OWN_INCOME, id: undefined }],
    });
  });

  it.each([
    ["USD", "COP", 4000, 4_800_000, 3_600_000, 820_000, 4000],
    ["COP", "USD", 0.00025, 3_000, 2_250, 513, 3],
  ] as const)(
    "converts %s to %s, with payments whose totals add up",
    (from, to, rate, principal, income, scheduled, penalty) => {
      const payload = buildCopy(countedRecords(usedDevice(from)), {
        copyId: "c1",
        currency: to,
        rate,
      });
      expect(payload.baseCurrency).toBe(to);
      expect(payload.loans[0].principalMinor).toBe(principal);
      expect(payload.income[0].amountMinor).toBe(income);
      expect(payload.payments[0]).toMatchObject({
        scheduledAmountMinor: scheduled,
        penaltyMinor: penalty,
        totalPaidMinor: scheduled + penalty,
      });
    },
  );
});

describe("removing what was copied", () => {
  const sent = countedRecords(usedDevice());

  it("removes the copied records and the untouched samples", () => {
    expect(removeCopied(usedDevice(), sent)).toMatchObject({
      loans: [],
      payments: [],
      income: [],
    });
  });

  it("keeps records added or changed since", () => {
    const workspace = usedDevice();
    workspace.income.push({ ...OWN_INCOME, id: "later" });
    workspace.payments.push({ ...sent.payments[0], installmentIndex: 2 });

    const left = removeCopied(workspace, sent);

    expect(ids(left.loans)).toEqual(["own-loan"]);
    expect(left.payments).toHaveLength(2);
    expect(ids(left.income)).toEqual(["later"]);
  });
});
