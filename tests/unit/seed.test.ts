import { describe, expect, it } from "vitest";
import { createInitialState } from "../../shared/storage/seed";

describe("new device state", () => {
  it("holds no records, which live on the server", () => {
    const { personal, business } = createInitialState().workspaces;

    for (const workspace of [personal, business]) {
      expect(workspace).toMatchObject({
        loans: [],
        payments: [],
        income: [],
      });
    }
    expect(personal.baseCurrency).toBe("USD");
    expect(business.baseCurrency).toBe("COP");
  });
});
