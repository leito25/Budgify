import { describe, expect, it, vi } from "vitest";
import { BusinessSettingsStore } from "../../shared/api/business-settings-store";
import { ApiClient, ApiError } from "../../shared/api/client";
import { BLANK_SETTINGS } from "../../shared/domain/business-settings";

function fakeClient(answer: unknown) {
  const request = vi.fn(() => Promise.resolve(answer));
  return { client: { request } as unknown as ApiClient, request };
}

const reply = {
  settings: { ...BLANK_SETTINGS, changedBy: null, changedAt: null },
  people: [],
};
const values = { ...BLANK_SETTINGS, companyName: "Co" };

describe("business settings store", () => {
  it("loads with GET and returns what the server holds", async () => {
    const { client, request } = fakeClient(reply);
    expect(await new BusinessSettingsStore(client).load()).toEqual(reply);
    expect(request).toHaveBeenCalledWith("GET", "/api/business-settings");
  });

  it("saves with PUT and returns what the server stored", async () => {
    const { client, request } = fakeClient(reply);
    expect(await new BusinessSettingsStore(client).save(values)).toEqual(reply);
    expect(request).toHaveBeenCalledWith(
      "PUT",
      "/api/business-settings",
      values,
    );
  });

  it("reports a failure instead of returning values", async () => {
    for (const status of [null, 500, 422]) {
      const request = vi.fn(() =>
        Promise.reject(new ApiError("Failed.", status, { taxRate: "No." })),
      );
      const store = new BusinessSettingsStore({
        request,
      } as unknown as ApiClient);
      await expect(store.save(values)).rejects.toMatchObject({ status });
    }
  });
});
