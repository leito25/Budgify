// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  BusinessData,
  BusinessStore,
} from "../../shared/api/business-store";
import { useBusinessData } from "../../shared/api/use-business-data";

const data = (region: "CO" | "US"): BusinessData => ({
  region,
  baseCurrency: "USD",
  loans: [],
  payments: [],
  income: [],
});

async function loaded() {
  const load = vi.fn(async () => data("CO"));
  const store = { load } as unknown as BusinessStore;
  const view = renderHook(() => useBusinessData(store, true));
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
    let answer: (data: BusinessData) => void = () => {};
    load.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    act(() => view.result.current.refresh());

    act(() => view.result.current.change((now) => ({ ...now })));
    await act(async () => answer(data("US")));

    expect(shown()).toBe("CO");
  });
});
