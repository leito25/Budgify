// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../shared/api/client";
import type { PersonalStore } from "../../shared/api/records-store";
import { useDeviceCopy } from "../../shared/api/use-device-copy";
import type { CopyPayload } from "../../shared/domain/device-records";
import type {
  Currency,
  IncomeEntry,
  Workspace,
} from "../../shared/domain/types";
import { MemoryStorageBackend } from "../../shared/storage/fallback";
import type { AppState } from "../../shared/storage/model";
import { StorageRepository } from "../../shared/storage/repository";
import { createInitialState } from "../../shared/storage/seed";
import {
  earlierSamples,
  OWN_INCOME,
  usedDevice,
} from "../fixtures/device-records";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function device(personal: Workspace) {
  const backend = new MemoryStorageBackend();
  const repository = new StorageRepository([backend]);
  const state = createInitialState();
  state.workspaces.personal = personal;
  await repository.load(state);
  const saved = async () =>
    (JSON.parse((await backend.get("budgify-state"))!) as { data: AppState })
      .data;
  return { repository, saved };
}

interface Options {
  personal?: Workspace;
  accountCurrency?: Currency | null;
  copy?: (payload: CopyPayload) => Promise<void>;
}

async function start({
  personal = usedDevice(),
  accountCurrency = "USD",
  copy = async () => {},
}: Options = {}) {
  const { repository, saved } = await device(personal);
  const send = vi.fn(copy);
  const store = { copy: send } as unknown as PersonalStore;
  const session = { current: true };
  const isCurrent = () => session.current;
  const onCopied = vi.fn();
  const render = (accountId = "ana") =>
    renderHook(() => {
      const [local, setLocal] = useState(repository.getState()!);
      const [sources] = useState(() => ({
        writeLocal: async (update: (state: AppState) => AppState) =>
          setLocal(await repository.update(update)),
      }));
      return useDeviceCopy({
        repository,
        device: local,
        accountId,
        accountCurrency,
        store,
        isCurrent,
        writeLocal: sources.writeLocal,
        onSaved: setLocal,
        onCopied,
      });
    });
  const view = render();
  await act(async () => {});
  return { view, render, send, session, saved, onCopied, repository };
}

type Started = Awaited<ReturnType<typeof start>>;

async function copy({ view }: Pick<Started, "view">) {
  await act(async () => view.result.current.copy());
  await waitFor(() => expect(view.result.current.copying).toBe(false));
}

/** As a tab still running an earlier version could. */
async function addIncome({ repository }: Started, entry: IncomeEntry) {
  await repository.update((state) => {
    const { personal } = state.workspaces;
    const income = [...personal.income, entry];
    return {
      ...state,
      workspaces: { ...state.workspaces, personal: { ...personal, income } },
    };
  });
}

const personalOf = async ({ saved }: Pick<Started, "saved">) =>
  (await saved()).workspaces.personal;

describe("the offer", () => {
  it("counts what the person entered or changed", async () => {
    const { view } = await start();
    expect(view.result.current.counts).toEqual({ loans: 1, income: 1 });
    expect(view.result.current.offered).toBe(true);
    expect(view.result.current.conversion).toBeNull();
  });

  it("is not made for untouched samples, which leave the device", async () => {
    const started = await start({ personal: earlierSamples() });
    expect(started.view.result.current.offered).toBe(false);
    await waitFor(async () =>
      expect((await personalOf(started)).loans).toEqual([]),
    );
    expect((await personalOf(started)).income).toEqual([]);
  });

  it("waits for the account's records", async () => {
    const started = await start({ accountCurrency: null });
    expect(started.view.result.current.offered).toBe(false);
    expect((await personalOf(started)).loans).toHaveLength(3);
  });

  it("sends nothing on Not now, and stays closed", async () => {
    const started = await start();

    await act(async () => started.view.result.current.close());

    expect(started.view.result.current.offered).toBe(false);
    expect(started.view.result.current.counts).not.toBeNull();
    expect(started.send).not.toHaveBeenCalled();
    expect((await started.saved()).copyOfferClosed).toBe(true);
    expect(started.render("sam").result.current.offered).toBe(false);
  });
});

describe("copying", () => {
  it("saves the pending copy before sending it", async () => {
    let atSend: AppState["pendingCopies"];
    const started: Started = await start({
      copy: async () => {
        atSend = (await started.saved()).pendingCopies;
      },
    });

    await copy(started);

    expect(atSend?.ana.payload).toEqual(started.send.mock.calls[0][0]);
  });

  it("removes the records once the server confirms", async () => {
    const started = await start();

    await copy(started);

    expect(await personalOf(started)).toMatchObject({
      loans: [],
      payments: [],
      income: [],
    });
    expect((await started.saved()).pendingCopies?.ana).toBeUndefined();
    expect(started.onCopied).toHaveBeenCalledOnce();
    expect(started.view.result.current.counts).toBeNull();
    expect(started.view.result.current.offered).toBe(false);
  });

  it("keeps the records after a lost answer and resends the same copy", async () => {
    const started = await start();
    started.send.mockRejectedValueOnce(new ApiError("down", null));

    await copy(started);

    expect(started.view.result.current.failure).toEqual({ record: undefined });
    expect((await personalOf(started)).loans).toHaveLength(1);

    await copy(started);

    const [first, second] = started.send.mock.calls;
    expect(second[0]).toEqual(first[0]);
    expect(started.view.result.current.failure).toBeNull();
  });

  it("resends what an account first sent, after another account tried", async () => {
    const started = await start();
    const lost = new ApiError("down", null);
    started.send.mockRejectedValueOnce(lost).mockRejectedValueOnce(lost);
    await copy(started);
    await addIncome(started, { ...OWN_INCOME, id: "later", source: "Tips" });
    await copy({ view: started.render("sam") });

    await copy({ view: started.render("ana") });

    const [first, other, retry] = started.send.mock.calls.map(([sent]) => sent);
    expect(other.copyId).not.toBe(first.copyId);
    expect(retry).toEqual(first);
    // What was never sent stays on the device.
    expect((await personalOf(started)).income).toMatchObject([{ id: "later" }]);
  });

  it("forgets other accounts' copies once nothing is left to copy", async () => {
    const started = await start();
    started.send.mockRejectedValueOnce(new ApiError("down", null));
    await copy(started);

    await copy({ view: started.render("sam") });

    expect((await started.saved()).pendingCopies).toBeUndefined();
  });

  it("names a refused record and forgets the refused copy", async () => {
    const detail = [{ loc: ["body", "loans", 0, "rate"], msg: "Too high" }];
    const started = await start();
    started.send.mockRejectedValueOnce(new ApiError("no", 422, detail));

    await copy(started);

    expect(started.view.result.current.failure).toEqual({
      record: "Sewing machine",
    });
    expect((await started.saved()).pendingCopies?.ana).toBeUndefined();
    expect((await personalOf(started)).loans).toHaveLength(1);
  });

  it("changes nothing for an answer that arrives after sign-out", async () => {
    let answer: () => void = () => {};
    const started = await start({
      copy: () => new Promise<void>((resolve) => (answer = resolve)),
    });
    await act(async () => started.view.result.current.copy());
    await waitFor(() => expect(started.send).toHaveBeenCalled());
    expect(started.view.result.current.copying).toBe(true);
    const before = await started.saved();

    started.session.current = false;
    await act(async () => answer());

    expect(await started.saved()).toEqual(before);
    expect(started.onCopied).not.toHaveBeenCalled();
  });

  it("is unavailable without an exchange rate", async () => {
    const started = await start({ personal: usedDevice("COP") });

    expect(started.view.result.current.conversion).toEqual({
      from: "COP",
      to: "USD",
    });
    expect(started.view.result.current.available).toBe(false);
    await copy(started);
    expect(started.send).not.toHaveBeenCalled();
  });

  it("converts at the current rate", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({ result: "success", rates: { USD: 0.00025 } }),
      ),
    );
    const started = await start({ personal: usedDevice("COP") });
    await waitFor(() =>
      expect(started.view.result.current.available).toBe(true),
    );

    await copy(started);

    expect(started.send.mock.calls[0][0]).toMatchObject({
      baseCurrency: "USD",
      loans: [{ principalMinor: 3000 }],
    });
  });
});
