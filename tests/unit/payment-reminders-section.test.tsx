// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate, type Language } from "../../shared/i18n";
import { PaymentRemindersSection } from "../../src/settings/PaymentRemindersSection";

const platform = vi.hoisted(() => ({ android: true }));
vi.mock("../../shared/native/platform.ts", () => ({
  isAndroidApp: () => platform.android,
}));

function show({
  language = "en" as Language,
  blocked = false,
  smallBusiness = false,
  turn = vi.fn(async () => {}),
} = {}) {
  render(
    <PaymentRemindersSection
      reminders={{ on: false, blocked, turn }}
      smallBusiness={smallBusiness}
      t={(key) => translate(language, key)}
    />,
  );
  return turn;
}

beforeEach(() => (platform.android = true));
afterEach(cleanup);

describe("Payment reminders section", () => {
  it("is shown only in the app", () => {
    platform.android = false;
    show();

    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText("Payment reminders")).toBeNull();
  });

  it("has one switch, off until turned on", () => {
    const turn = show();
    const control = screen.getByRole<HTMLInputElement>("switch", {
      name: "Remind me about payments",
    });
    expect(control.checked).toBe(false);

    fireEvent.click(control);

    expect(turn).toHaveBeenCalledWith(true);
    expect(screen.queryByText(/blocked|out of date/)).toBeNull();
  });

  it("says when notifications are blocked, and how to allow them", () => {
    show({ blocked: true });

    expect(screen.getByRole("status").textContent).toContain(
      "Notifications are blocked. To allow them, open Android Settings",
    );
  });

  it("warns that Small Business reminders can be out of date", () => {
    show({ smallBusiness: true });

    expect(screen.getByText(/can be out of date/)).toBeTruthy();
  });

  it("reports a failure to save", async () => {
    show({ turn: vi.fn().mockRejectedValue(new Error("full")) });

    fireEvent.click(screen.getByRole("switch"));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "could not be saved",
    );
  });

  it("is in Spanish when the account is", () => {
    show({ language: "es", blocked: true, smallBusiness: true });

    expect(screen.getByRole("heading").textContent).toBe(
      "Recordatorios de pago",
    );
    expect(screen.getByRole("switch", { name: "Recordarme los pagos" }));
    expect(screen.getByRole("status").textContent).toContain("bloqueadas");
    expect(screen.getByText(/desactualizados/)).toBeTruthy();
  });
});
