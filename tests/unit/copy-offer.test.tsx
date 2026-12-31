// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeviceCopy } from "../../shared/api/use-device-copy";
import {
  translate,
  type Language,
  type TranslationKey,
} from "../../shared/i18n";
import { CopyOffer } from "../../src/personal/CopyOffer";
import { deviceCopy } from "../fixtures/device-copy";

Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  },
});

Object.defineProperty(HTMLDialogElement.prototype, "close", {
  configurable: true,
  value(this: HTMLDialogElement) {
    this.removeAttribute("open");
  },
});

const platform = vi.hoisted(() => ({ android: false }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));

afterEach(() => {
  cleanup();
  platform.android = false;
});

function open(changes: Partial<DeviceCopy> = {}, language: Language = "en") {
  const made = deviceCopy(changes);
  render(
    <CopyOffer
      deviceCopy={made}
      email="ana@budgify.ng"
      t={(key: TranslationKey) => translate(language, key)}
    />,
  );
  return made;
}

const button = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;

describe("the copy offer", () => {
  it("says what would be copied and where to", () => {
    open();

    expect(
      screen.getByRole("heading", {
        name: "Copy your records to your account",
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "This browser has 2 loans and 1 income entry. Copy them to ana@budgify.ng?",
      ),
    ).toBeTruthy();
    expect(
      screen.getByText("They stay on this browser until copied."),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says phone on a phone, in Spanish too", () => {
    platform.android = true;
    open({}, "es");

    expect(
      screen.getByText(/^Este teléfono tiene 2 préstamos y 1 ingreso\./),
    ).toBeTruthy();
    expect(button("Copiar a mi cuenta")).toBeTruthy();
    expect(button("Ahora no")).toBeTruthy();
  });

  it("copies or closes", () => {
    const made = open();

    fireEvent.click(button("Copy to my account"));
    fireEvent.click(button("Not now"));

    expect(made.copy).toHaveBeenCalledOnce();
    expect(made.close).toHaveBeenCalledOnce();
  });

  it("takes Escape as Not now", () => {
    const made = open();

    fireEvent(
      document.querySelector("dialog")!,
      new Event("cancel", { cancelable: true }),
    );

    expect(made.close).toHaveBeenCalledOnce();
  });

  it("disables both buttons while copying, and ignores Escape", () => {
    const made = open({ copying: true });

    expect(button("Copying…").disabled).toBe(true);
    expect(button("Not now").disabled).toBe(true);
    fireEvent(
      document.querySelector("dialog")!,
      new Event("cancel", { cancelable: true }),
    );
    expect(made.close).not.toHaveBeenCalled();
  });

  it("says the amounts will be converted", () => {
    open({ conversion: { from: "COP", to: "USD" } });
    expect(
      screen.getByText(
        "Amounts will be converted from COP to USD at the current rate.",
      ),
    ).toBeTruthy();
  });

  it("cannot copy without a rate", () => {
    open({ conversion: { from: "COP", to: "USD" }, available: false });

    expect(screen.getByRole("status").textContent).toContain(
      "A connection is needed to get an exchange rate.",
    );
    expect(button("Copy to my account").disabled).toBe(true);
    expect(screen.queryByText(/will be converted/)).toBeNull();
  });

  it("announces a failure and names a refused record", () => {
    open({ failure: { record: "Car" } });

    expect(screen.getByRole("alert").textContent).toBe(
      "Your records could not be copied. They are still on this browser. This record could not be accepted: Car.",
    );
  });
});
