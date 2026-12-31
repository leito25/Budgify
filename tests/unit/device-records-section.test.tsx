// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { DeviceCopy } from "../../shared/api/use-device-copy";
import { translate, type TranslationKey } from "../../shared/i18n";
import { DeviceRecordsSection } from "../../src/settings/DeviceRecordsSection";
import { deviceCopy } from "../fixtures/device-copy";

afterEach(cleanup);

function show(changes: Partial<DeviceCopy> = {}) {
  const made = deviceCopy(changes);
  const view = render(
    <DeviceRecordsSection
      deviceCopy={made}
      email="ana@budgify.ng"
      t={(key: TranslationKey) => translate("en", key)}
    />,
  );
  return { made, view };
}

describe("records on this device", () => {
  it("shows the counts and copies", () => {
    const { made } = show({ offered: false });

    expect(
      screen.getByRole("heading", { name: "Records on this browser" }),
    ).toBeTruthy();
    expect(screen.getByText(/2 loans and 1 income entry/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy to my account" }));
    expect(made.copy).toHaveBeenCalledOnce();
  });

  it("is not there without records", () => {
    const { view } = show({ counts: null });
    expect(view.container.textContent).toBe("");
  });
});
