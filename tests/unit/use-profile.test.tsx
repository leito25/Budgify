// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HistoryPage, ProfileStore } from "../../shared/api/profile-store";
import { useProfile, useProfileHistory } from "../../shared/api/use-profile";
import type { Profile, ProfileValues } from "../../shared/domain/profile";

afterEach(cleanup);

const profile = (name: string): Profile => ({
  name,
  address: "",
  email: "",
  phone: "",
  updatedAt: "2026-11-23T12:00:00+00:00",
});
const values = (name: string): ProfileValues => ({
  name,
  address: "",
  email: "",
  phone: "",
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function fakeStore(overrides: Record<string, unknown> = {}) {
  const store = {
    get: vi.fn(() => Promise.resolve(profile("Ana"))),
    save: vi.fn((given: ProfileValues) => Promise.resolve(profile(given.name))),
    getHistory: vi.fn(() => Promise.resolve({ entries: [], total: 0 })),
    ...overrides,
  };
  return store as unknown as ProfileStore & typeof store;
}

describe("useProfile", () => {
  it("loads once for a person and is not loaded before that", async () => {
    const store = fakeStore();
    const { result, rerender } = renderHook(() => useProfile(store, "ana"));
    expect(result.current.loaded).toBe(false);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.profile?.name).toBe("Ana");
    rerender();
    expect(store.get).toHaveBeenCalledTimes(1);
  });

  it("does nothing without a person", () => {
    const store = fakeStore();
    const { result } = renderHook(() => useProfile(store, null));
    expect(result.current).toMatchObject({ loaded: false, failed: false });
    expect(store.get).not.toHaveBeenCalled();
  });

  it("is not loaded after a failed load", async () => {
    const store = fakeStore({
      get: vi.fn(() => Promise.reject(new Error("x"))),
    });
    const { result } = renderHook(() => useProfile(store, "ana"));
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.loaded).toBe(false);
    expect(result.current.profile).toBeNull();
  });

  it("loads again on reload", async () => {
    const store = fakeStore();
    const { result } = renderHook(() => useProfile(store, "ana"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.reload());
    await waitFor(() => expect(store.get).toHaveBeenCalledTimes(2));
  });

  it("drops a load that finishes after sign-out", async () => {
    const late = deferred<Profile>();
    const store = fakeStore({ get: vi.fn(() => late.promise) });
    const { result, rerender } = renderHook(
      ({ person }) => useProfile(store, person),
      { initialProps: { person: "ana" as string | null } },
    );
    rerender({ person: null });
    await act(async () => late.resolve(profile("Ana")));
    expect(result.current.loaded).toBe(false);
    expect(result.current.profile).toBeNull();
  });

  it("drops a load for the earlier person when another signs in", async () => {
    const first = deferred<Profile>();
    const second = deferred<Profile>();
    const get = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValue(second.promise);
    const store = fakeStore({ get });
    const { result, rerender } = renderHook(
      ({ person }) => useProfile(store, person),
      { initialProps: { person: "ana" } },
    );
    rerender({ person: "sam" });
    await act(async () => first.resolve(profile("Ana")));
    expect(result.current.profile).toBeNull();
    await act(async () => second.resolve(profile("Sam")));
    expect(result.current.profile?.name).toBe("Sam");
  });

  it("never shows one person's profile under another", async () => {
    const store = fakeStore();
    const { result, rerender } = renderHook(
      ({ person }) => useProfile(store, person),
      { initialProps: { person: "ana" } },
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));
    rerender({ person: "sam" });
    expect(result.current.loaded).toBe(false);
    expect(result.current.profile).toBeNull();
  });

  it("returns and shows what the server saved", async () => {
    const store = fakeStore();
    const { result } = renderHook(() => useProfile(store, "ana"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    let saved: Profile | null = null;
    await act(async () => {
      saved = await result.current.save(values("Ana B"));
    });
    expect(saved).toMatchObject({ name: "Ana B" });
    expect(result.current.profile?.name).toBe("Ana B");
  });

  it("counts every save the server answered, so history is read again", async () => {
    const store = fakeStore();
    const { result } = renderHook(() => useProfile(store, "ana"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.revision).toBe(0);
    await act(async () => {
      await result.current.save(values("Ana"));
    });
    await act(async () => {
      await result.current.save(values("Ana"));
    });
    expect(result.current.revision).toBe(2);
  });

  it("drops a save that finishes after another person signed in", async () => {
    const late = deferred<Profile>();
    const store = fakeStore({ save: vi.fn(() => late.promise) });
    const { result, rerender } = renderHook(
      ({ person }) => useProfile(store, person),
      { initialProps: { person: "ana" } },
    );
    await waitFor(() => expect(result.current.loaded).toBe(true));
    let pending!: Promise<Profile | null>;
    act(() => {
      pending = result.current.save(values("Late"));
    });
    rerender({ person: "sam" });
    await act(async () => late.resolve(profile("Late")));
    await expect(pending).resolves.toBeNull();
    expect(result.current.profile?.name).not.toBe("Late");
  });

  it("lets a failed save reject and keeps the loaded profile", async () => {
    const store = fakeStore({
      save: vi.fn(() => Promise.reject(new Error("down"))),
    });
    const { result } = renderHook(() => useProfile(store, "ana"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await expect(result.current.save(values("X"))).rejects.toThrow("down");
    expect(result.current.profile?.name).toBe("Ana");
  });

  it("does not save without a person", async () => {
    const store = fakeStore();
    const { result } = renderHook(() => useProfile(store, null));
    await expect(result.current.save(values("X"))).resolves.toBeNull();
    expect(store.save).not.toHaveBeenCalled();
  });
});

describe("useProfileHistory", () => {
  const entry = (id: number) => ({
    id,
    changedAt: "2026-11-23T12:00:00+00:00",
    changes: { name: { from: "", to: `n${id}` } },
  });
  const page = (ids: number[], total: number): HistoryPage => ({
    entries: ids.map(entry),
    total,
  });

  it("loads the newest page and offers more when there is more", async () => {
    const getHistory = vi
      .fn()
      .mockResolvedValueOnce(page([3, 2], 3))
      .mockResolvedValueOnce(page([1], 3));
    const store = fakeStore({ getHistory });
    const { result } = renderHook(() => useProfileHistory(store, "ana", "v1"));
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.showMore());
    await waitFor(() => expect(result.current.entries).toHaveLength(3));
    expect(getHistory).toHaveBeenLastCalledWith(50, 2);
    expect(result.current.hasMore).toBe(false);
  });

  it("starts over when the settings change", async () => {
    const getHistory = vi.fn().mockResolvedValue(page([1], 1));
    const store = fakeStore({ getHistory });
    const { result, rerender } = renderHook(
      ({ version }) => useProfileHistory(store, "ana", version),
      { initialProps: { version: "v1" } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ version: "v2" });
    expect(result.current.status).toBe("loading");
    expect(result.current.entries).toEqual([]);
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(getHistory).toHaveBeenCalledTimes(2);
  });

  it("reports a failed load", async () => {
    const store = fakeStore({
      getHistory: vi.fn(() => Promise.reject(new Error("x"))),
    });
    const { result } = renderHook(() => useProfileHistory(store, "ana", "v1"));
    await waitFor(() => expect(result.current.status).toBe("error"));
  });

  it("keeps what it has when older entries fail to load", async () => {
    const getHistory = vi
      .fn()
      .mockResolvedValueOnce(page([2], 2))
      .mockRejectedValueOnce(new Error("x"));
    const store = fakeStore({ getHistory });
    const { result } = renderHook(() => useProfileHistory(store, "ana", "v1"));
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.showMore());
    await waitFor(() => expect(result.current.loadingMore).toBe(false));
    expect(result.current.entries).toHaveLength(1);
    expect(result.current.hasMore).toBe(true);
  });

  it("drops older entries that arrive after the settings changed", async () => {
    const more = deferred<HistoryPage>();
    const getHistory = vi
      .fn()
      .mockResolvedValueOnce(page([2], 2))
      .mockReturnValueOnce(more.promise)
      .mockResolvedValue(page([9], 1));
    const store = fakeStore({ getHistory });
    const { result, rerender } = renderHook(
      ({ version }) => useProfileHistory(store, "ana", version),
      { initialProps: { version: "v1" } },
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    act(() => result.current.showMore());
    rerender({ version: "v2" });
    await waitFor(() => expect(result.current.entries[0]?.id).toBe(9));
    await act(async () => more.resolve(page([1], 2)));
    expect(result.current.entries.map((item) => item.id)).toEqual([9]);
  });
});
