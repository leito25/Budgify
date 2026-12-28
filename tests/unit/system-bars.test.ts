// @vitest-environment jsdom
import { SystemBars } from "@capacitor/core";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSystemBars } from "../../shared/native/system-bars";
import type { Theme } from "../../shared/storage/model";
import { useResolvedTheme } from "../../shared/theme/theme";

const platform = vi.hoisted(() => ({ android: true }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));
vi.mock("@capacitor/core", () => ({
  SystemBars: { setStyle: vi.fn(async () => {}) },
  SystemBarsStyle: { Dark: "DARK", Light: "LIGHT" },
}));

let deviceChanged = () => {};
const device = {
  matches: false,
  addEventListener: (_name: string, listener: () => void) =>
    (deviceChanged = listener),
  removeEventListener: () => {},
};

const bars = (choice: Theme) =>
  renderHook((theme: Theme) => useSystemBars(useResolvedTheme(theme)), {
    initialProps: choice,
  });
const styles = () =>
  vi.mocked(SystemBars.setStyle).mock.calls.map(([options]) => options.style);

beforeEach(() => {
  platform.android = true;
  device.matches = false;
  window.matchMedia = () => device as unknown as MediaQueryList;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("system bars", () => {
  it("follow Light and Dark", () => {
    const view = bars("light");
    view.rerender("dark");

    expect(styles()).toEqual(["LIGHT", "DARK"]);
  });

  it("follow the device under System", () => {
    bars("system");

    act(() => {
      device.matches = true;
      deviceChanged();
    });

    expect(styles()).toEqual(["LIGHT", "DARK"]);
  });

  it("are left alone on the web", () => {
    platform.android = false;
    bars("dark");

    expect(SystemBars.setStyle).not.toHaveBeenCalled();
  });
});
