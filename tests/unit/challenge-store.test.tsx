// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { ApiClient } from "../../shared/api/client";
import { ChallengeStore } from "../../shared/api/challenge-store";
import { useChallengeProgress } from "../../shared/api/use-challenge-progress";
import { stubFetch } from "./fake-backend";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function storeOver() {
  const client = new ApiClient({
    getToken: () => Promise.resolve("access-token"),
    onSignedOut: vi.fn(),
  });
  return new ChallengeStore(client);
}

function setup(enabled = true) {
  const backend = stubFetch();
  const store = storeOver();
  const hook = renderHook(() => useChallengeProgress(store, enabled));
  return { backend, hook };
}

function firstFinished(state: { status: string; progress?: unknown }) {
  const progress = state.progress as
    { challenges: { finished: boolean }[] } | undefined;
  return progress?.challenges[0].finished;
}

const posts = (requests: string[]) =>
  requests.filter((request) => request.startsWith("POST"));

describe("challenge store and hook", () => {
  it("shows nothing until progress has loaded", async () => {
    const { hook } = setup();
    expect(hook.result.current.state.status).toBe("loading");
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
  });

  it("does not load while disabled", () => {
    const { backend, hook } = setup(false);
    expect(hook.result.current.state.status).toBe("idle");
    expect(backend.requests).toEqual([]);
  });

  it("applies what the server saved after an answer", async () => {
    const { hook } = setup();
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    await act(() => hook.result.current.answer(1, "b"));
    expect(firstFinished(hook.result.current.state)).toBe(true);
  });

  it("refuses a skipped challenge without calling the server", async () => {
    const { backend, hook } = setup();
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    const outcome = await act(() => hook.result.current.answer(3, "a"));
    expect(outcome).toEqual({ status: "refused", reason: "wrongChallenge" });
    expect(posts(backend.requests)).toEqual([]);
  });

  it("reports a failed save and leaves progress unchanged", async () => {
    const { backend, hook } = setup();
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    backend.failWrites = true;
    const outcome = await act(() => hook.result.current.answer(1, "b"));
    expect(outcome).toEqual({ status: "failed", unreachable: false });
    expect(firstFinished(hook.result.current.state)).toBe(false);
  });

  it("sends only one save when clicked twice at once", async () => {
    const { backend, hook } = setup();
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    await act(async () => {
      const first = hook.result.current.answer(1, "a");
      const second = await hook.result.current.answer(1, "a");
      expect(second.status).toBe("refused");
      await first;
    });
    expect(posts(backend.requests)).toHaveLength(1);
  });

  it("shows an error when progress cannot load", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const store = storeOver();
    const hook = renderHook(() => useChallengeProgress(store, true));
    await waitFor(() => expect(hook.result.current.state.status).toBe("error"));
  });
  it("drops a save that finishes after sign-out", async () => {
    const backend = stubFetch();
    const real = storeOver();
    const progress = await real.load();
    let finishSave: (value: unknown) => void = () => {};
    const slow = {
      load: () => Promise.resolve(progress),
      answer: () => new Promise((resolve) => (finishSave = resolve)),
    } as unknown as ChallengeStore;
    const hook = renderHook(
      ({ enabled }) => useChallengeProgress(slow, enabled),
      { initialProps: { enabled: true } },
    );
    await waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    let pending!: Promise<unknown>;
    act(() => {
      pending = hook.result.current.answer(1, "b");
    });
    hook.rerender({ enabled: false });
    expect(hook.result.current.state.status).toBe("idle");
    const saved = await real.answer(1, "b");
    await act(async () => {
      finishSave(saved);
      await pending;
    });
    hook.rerender({ enabled: true });
    expect(hook.result.current.state.status).toBe("loading");
    expect(backend.requests.length).toBeGreaterThan(0);
  });
});
