import { describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../shared/api/client";
import { PreferencesStore } from "../../shared/api/preferences-store";
import type { PreferenceChanges } from "../../shared/domain/preferences";

const SAVED = { workspace: "personal", currency: "COP", language: "es" };

function storeAnswering(answer: () => Promise<unknown>) {
  const request = vi.fn(answer);
  const client = { request } as unknown as ApiClient;
  return { store: new PreferencesStore(client), request };
}

describe("preferences store", () => {
  it("tells nothing saved apart from a failure", async () => {
    const none = storeAnswering(async () => ({ preferences: null }));
    await expect(none.store.get()).resolves.toBeNull();
    const down = storeAnswering(() => Promise.reject(new Error("down")));
    await expect(down.store.get()).rejects.toThrow("down");
  });

  it.each([{}, { preferences: { ...SAVED, currency: "EUR" } }])(
    "refuses to use %j",
    async (body) => {
      const { store } = storeAnswering(async () => body);
      await expect(store.get()).rejects.toThrow();
    },
  );

  it("sends only the changed choices", async () => {
    const { store, request } = storeAnswering(async () => SAVED);
    await expect(store.save({ currency: "COP" })).resolves.toEqual(SAVED);
    expect(request).toHaveBeenCalledWith("PATCH", "/api/preferences", {
      currency: "COP",
    });
  });

  it("sends nothing it would refuse", async () => {
    const { store, request } = storeAnswering(async () => SAVED);
    const bad = { language: "fr" } as unknown as PreferenceChanges;
    await expect(store.save(bad)).rejects.toThrow();
    await expect(store.save({})).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});
