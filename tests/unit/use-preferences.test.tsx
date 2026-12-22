// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PreferencesStore } from "../../shared/api/preferences-store";
import { usePreferences } from "../../shared/api/use-preferences";
import type {
  PreferenceChanges,
  Preferences,
} from "../../shared/domain/preferences";

afterEach(cleanup);

const SAVED: Preferences = {
  workspace: "personal",
  currency: "COP",
  language: "es",
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function fakeStore(overrides: Record<string, unknown> = {}) {
  const store = {
    get: vi.fn(() => Promise.resolve<Preferences | null>(SAVED)),
    save: vi.fn((changes: PreferenceChanges) =>
      Promise.resolve({ ...SAVED, ...changes }),
    ),
    ...overrides,
  };
  return store as unknown as PreferencesStore & typeof store;
}

function open(store: PreferencesStore) {
  const restore = {
    remember: vi.fn(() => Promise.resolve()),
    apply: vi.fn(() => "first" as string | undefined),
  };
  const view = renderHook(
    ({ signInId }) => usePreferences(store, signInId, restore),
    { initialProps: { signInId: "first" } },
  );
  const settle = () =>
    waitFor(() => expect(view.result.current.status).not.toBe("loading"));
  return { ...view, restore, settle };
}

describe("usePreferences", () => {
  it("is loading until the record has been restored", async () => {
    const view = open(fakeStore());
    expect(view.result.current.status).toBe("loading");
    await view.settle();
    expect(view.result.current).toMatchObject({
      status: "ready",
      preferences: SAVED,
    });
    expect(view.restore.remember).toHaveBeenCalledWith(SAVED);
    expect(view.restore.apply).toHaveBeenCalledWith(SAVED);
  });

  it("tells none from failed, and loads again on request", async () => {
    const get = vi
      .fn()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValue(null);
    const view = open(fakeStore({ get }));
    await view.settle();
    expect(view.result.current.status).toBe("failed");
    expect(view.restore.apply).not.toHaveBeenCalled();
    act(() => view.result.current.reload());
    await view.settle();
    expect(view.result.current.status).toBe("none");
  });

  it("applies only the fields sent", async () => {
    const elsewhere = { ...SAVED, workspace: "business", currency: "USD" };
    const save = vi.fn(() => Promise.resolve(elsewhere));
    const view = open(fakeStore({ save }));
    await view.settle();
    await act(() => view.result.current.save({ currency: "USD" }));
    expect(view.result.current.preferences).toEqual({
      ...SAVED,
      currency: "USD",
    });
  });

  it("keeps the old value when a save fails", async () => {
    const save = vi.fn(() => Promise.reject(new Error("down")));
    const view = open(fakeStore({ save }));
    await view.settle();
    await act(() =>
      expect(view.result.current.save({ language: "en" })).rejects.toThrow(),
    );
    expect(view.result.current).toMatchObject({
      status: "ready",
      preferences: SAVED,
    });
  });

  it("is saving until the answer, and takes one save at a time", async () => {
    const answer = deferred<Preferences>();
    const store = fakeStore({ save: vi.fn(() => answer.promise) });
    const view = open(store);
    await view.settle();
    act(() => void view.result.current.save({ language: "en" }));
    expect(view.result.current.status).toBe("saving");
    await act(() => view.result.current.save({ currency: "USD" }));
    await act(async () => answer.resolve({ ...SAVED, language: "en" }));
    expect(store.save).toHaveBeenCalledTimes(1);
    expect(view.result.current.status).toBe("ready");
  });

  it("drops a load that finishes after a new sign-in", async () => {
    const late = deferred<Preferences>();
    const get = vi.fn().mockReturnValueOnce(late.promise);
    get.mockResolvedValue(null);
    const view = open(fakeStore({ get }));
    view.restore.apply.mockReturnValue("second");
    view.rerender({ signInId: "second" });
    await view.settle();
    await act(async () => late.resolve(SAVED));
    expect(view.result.current.status).toBe("none");
    expect(view.restore.remember).toHaveBeenCalledTimes(1);
  });

  it("drops a save that finishes after a new sign-in", async () => {
    const answer = deferred<Preferences>();
    const view = open(fakeStore({ save: vi.fn(() => answer.promise) }));
    await view.settle();
    let result!: Promise<Preferences | null>;
    act(() => {
      result = view.result.current.save({ language: "en" });
    });
    view.restore.apply.mockReturnValue("second");
    view.rerender({ signInId: "second" });
    await act(async () => answer.resolve({ ...SAVED, language: "en" }));
    await expect(result).resolves.toBeNull();
    expect(view.result.current.preferences).toEqual(SAVED);
  });

  it("carries the record to a new sign-in id without loading", async () => {
    const store = fakeStore();
    const view = open(store);
    await view.settle();
    act(() => view.result.current.carryOver("switched"));
    view.rerender({ signInId: "switched" });
    expect(view.result.current.status).toBe("ready");
    expect(store.get).toHaveBeenCalledTimes(1);
  });
});
