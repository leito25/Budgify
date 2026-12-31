// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RecordsData, RecordsStore } from "../../shared/api/records-store";
import {
  useRecordsData,
  withRecordsData,
} from "../../shared/api/use-records-data";
import { createInitialState } from "../../shared/storage/seed";
import { usedDevice } from "../fixtures/device-records";

const data = (region: "CO" | "US"): RecordsData => ({
  region,
  baseCurrency: "USD",
  loans: [],
  payments: [],
  income: [],
});

async function loaded() {
  const load = vi.fn(async () => data("CO"));
  const store = { load } as unknown as RecordsStore;
  const view = renderHook(() => useRecordsData(store, true));
  await waitFor(() => expect(view.result.current.state.status).toBe("ready"));
  const shown = () => {
    const { state } = view.result.current;
    return state.status === "ready" ? state.data.region : state.status;
  };
  return { load, view, shown };
}

afterEach(cleanup);

describe("a quiet refresh", () => {
  it("replaces the records without showing a load", async () => {
    const { load, view, shown } = await loaded();
    load.mockResolvedValueOnce(data("US"));

    act(() => view.result.current.refresh());
    expect(shown()).toBe("CO");

    await waitFor(() => expect(shown()).toBe("US"));
  });

  it("keeps the shown records when it fails", async () => {
    const { load, view, shown } = await loaded();
    load.mockRejectedValueOnce(new Error("offline"));

    await act(async () => view.result.current.refresh());

    expect(shown()).toBe("CO");
  });

  it("does not overwrite a newer change", async () => {
    const { load, view, shown } = await loaded();
    let answer: (data: RecordsData) => void = () => {};
    load.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    act(() => view.result.current.refresh());

    act(() => view.result.current.change((now) => ({ ...now })));
    await act(async () => answer(data("US")));

    expect(shown()).toBe("CO");
  });
});

describe("another store", () => {
  it("never shows the earlier store's records, or its late answer", async () => {
    let answer: (data: RecordsData) => void = () => {};
    const first = { load: async () => data("CO") };
    const second = { load: () => new Promise((resolve) => (answer = resolve)) };
    const seen: string[] = [];
    const view = renderHook(
      ({ store }) => {
        const handle = useRecordsData(store as RecordsStore, true);
        if (store === (second as unknown)) seen.push(handle.state.status);
        return handle;
      },
      { initialProps: { store: first as unknown } },
    );
    await waitFor(() => expect(view.result.current.state.status).toBe("ready"));

    view.rerender({ store: second });
    view.rerender({ store: first });
    await act(async () => answer(data("US")));

    expect(new Set(seen)).toEqual(new Set(["loading"]));
    await waitFor(() =>
      expect(view.result.current.state).toMatchObject({
        data: { region: "CO" },
      }),
    );
  });
});

describe("the overlay", () => {
  it("replaces one workspace and keeps the device's region without one", () => {
    const local = createInitialState();
    const records = { ...data("CO"), region: undefined, baseCurrency: "COP" };

    const shown = withRecordsData(local, "personal", records as RecordsData);

    expect(shown.workspaces.personal.baseCurrency).toBe("COP");
    expect(shown.workspaces.personal.region).toBe("US");
    expect(shown.workspaces.business).toBe(local.workspaces.business);
  });

  it("shows none of the device's records before the account's load", () => {
    const local = createInitialState();
    local.workspaces.personal = usedDevice();

    const shown = withRecordsData(local, "personal", null);

    const { loans, payments, income } = shown.workspaces.personal;
    expect([loans, payments, income]).toEqual([[], [], []]);
    expect(local.workspaces.personal.loans).not.toEqual([]);
  });
});
