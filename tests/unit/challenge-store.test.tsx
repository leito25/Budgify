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
  const hook = renderHook(() =>
    useChallengeProgress(store, enabled, "personal"),
  );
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
    const hook = renderHook(() =>
      useChallengeProgress(store, true, "personal"),
    );
    await waitFor(() => expect(hook.result.current.state.status).toBe("error"));
  });

  /** A store whose save waits until the test lets it finish. */
  async function pendingSave() {
    stubFetch();
    const real = storeOver();
    let finishSave: () => Promise<void> = () => Promise.resolve();
    const load = vi.fn(() => real.load());
    const slow = {
      load,
      answer: (number: number, option: "b") =>
        new Promise((resolve) => {
          finishSave = async () => resolve(await real.answer(number, option));
        }),
    } as unknown as ChallengeStore;
    const hook = renderHook(
      ({ enabled, workspace }) =>
        useChallengeProgress(slow, enabled, workspace),
      {
        initialProps: {
          enabled: true,
          workspace: "personal" as "personal" | "business",
        },
      },
    );
    const ready = () =>
      waitFor(() => expect(hook.result.current.state.status).toBe("ready"));
    await ready();
    let pending!: Promise<unknown>;
    act(() => {
      pending = hook.result.current.answer(1, "b");
    });
    const finish = () =>
      act(async () => {
        await finishSave();
        await pending;
      });
    return { hook, load, ready, finish };
  }

  it("ignores a save that finishes after sign-out", async () => {
    const { hook, load, finish } = await pendingSave();
    hook.rerender({ enabled: false, workspace: "personal" });
    await finish();
    expect(hook.result.current.state.status).toBe("idle");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "a workspace change",
      (hook: Awaited<ReturnType<typeof pendingSave>>["hook"]) =>
        hook.rerender({ enabled: true, workspace: "business" }),
    ],
    [
      "a reload",
      (hook: Awaited<ReturnType<typeof pendingSave>>["hook"]) =>
        act(() => hook.result.current.reload()),
    ],
  ])("loads again when a save finishes after %s", async (_, change) => {
    const { hook, load, ready, finish } = await pendingSave();
    change(hook);
    await ready();
    // This load started before the save was made, so it does not include it.
    expect(firstFinished(hook.result.current.state)).toBe(false);
    await finish();
    await ready();
    expect(load).toHaveBeenCalledTimes(3);
    expect(firstFinished(hook.result.current.state)).toBe(true);
  });
});
