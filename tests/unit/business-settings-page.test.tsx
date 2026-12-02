// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { BusinessSettingsStore } from "../../shared/api/business-settings-store";
import { ApiClient } from "../../shared/api/client";
import { translate, type Language } from "../../shared/i18n";
import { BusinessSettingsPage } from "../../src/business-settings/BusinessSettingsPage";
import { FakeBackend, stubFetch } from "./fake-backend";

let backend: FakeBackend;

beforeEach(() => {
  backend = stubFetch();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(language: Language = "en") {
  const client = new ApiClient({
    getToken: () => Promise.resolve("token"),
    onSignedOut: vi.fn(),
  });
  render(
    <BusinessSettingsPage
      store={new BusinessSettingsStore(client)}
      language={language}
      t={(key) => translate(language, key)}
    />,
  );
}

async function openLoaded() {
  open();
  await screen.findByLabelText("Company name");
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function save(name = "Save") {
  fireEvent.click(screen.getByRole("button", { name }));
}

function value(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement).value;
}

const saves = () => backend.requests.filter((r) => r.startsWith("PUT"));

describe("business settings page", () => {
  it("shows the saved values and who last changed them", async () => {
    await openLoaded();
    expect(value("Company name")).toBe("Casa Norte Café");
    expect(value("Tax rate (%)")).toBe("19");
    expect(value("Invoice prefix")).toBe("INV-");
    expect(
      screen.getByText(/Last changed by Sample Team on Nov 23, 2026/),
    ).toBeTruthy();
    expect(screen.queryByText(/Add your company name/)).toBeNull();
  });

  it("shows an editor without a name by email", async () => {
    backend.settings.changedBy = {
      id: "x",
      name: null,
      email: "sam@budgify.ng",
    };
    await openLoaded();
    expect(screen.getByText(/Last changed by sam@budgify.ng/)).toBeTruthy();
  });

  it("asks for a company name on a blank database and shows no last editor", async () => {
    backend.blankSettings();
    await openLoaded();
    expect(
      screen.getByText("Add your company name to finish setting up."),
    ).toBeTruthy();
    expect(value("Company name")).toBe("");
    expect(value("Payment terms (days)")).toBe("30");
    expect(screen.queryByText(/Last changed/)).toBeNull();
  });

  it("shows a message next to each invalid field, and sends nothing", async () => {
    await openLoaded();
    type("Company name", "   ");
    type("Tax rate (%)", "150");
    type("Payment terms (days)", "400");
    save();
    expect(await screen.findByText("Company name is required.")).toBeTruthy();
    expect(
      screen.getByText("Tax rate must be a number from 0 to 100."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Payment terms must be a whole number of days from 0 to 365.",
      ),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Tax rate (%)").getAttribute("aria-invalid"),
    ).toBe("true");
    expect(saves()).toEqual([]);
  });

  it.each([
    ["INV-", "inv-"],
    ["INV", "INV-"],
  ])("refuses the clashing prefixes %s and %s", async (quote, invoice) => {
    await openLoaded();
    type("Quote prefix", quote);
    type("Invoice prefix", invoice);
    save();
    expect(
      await screen.findByText(/Quote and invoice prefixes must differ/),
    ).toBeTruthy();
    expect(saves()).toEqual([]);
  });

  it("refuses a bad prefix and text that is too long", async () => {
    await openLoaded();
    type("Quote prefix", "QUO_");
    type("Tax label", "x".repeat(21));
    save();
    expect(
      await screen.findByText("Use 1 to 10 letters, digits or hyphens."),
    ).toBeTruthy();
    expect(screen.getByText("Use 20 characters or fewer.")).toBeTruthy();
  });

  it("saves valid values and shows the server's reply with the new editor", async () => {
    await openLoaded();
    type("Company name", "New Co");
    type("Tax rate (%)", "7.5");
    type("Quote prefix", "Quo-");
    save();
    await screen.findByText("Settings saved.");
    expect(backend.settings).toMatchObject({
      companyName: "New Co",
      taxRate: 7.5,
      quotePrefix: "Quo-",
    });
    expect(screen.getByText(/Last changed by Ana Test/)).toBeTruthy();
    expect(value("Company name")).toBe("New Co");
  });

  it("keeps the typed text and shows the field message when the server rejects", async () => {
    await openLoaded();
    backend.rejectNextSettings = { taxRate: "The server refused this rate." };
    type("Company name", "Typed Co");
    save();
    expect(
      await screen.findByText("The server refused this rate."),
    ).toBeTruthy();
    expect(value("Company name")).toBe("Typed Co");
    expect(backend.settings.companyName).toBe("Casa Norte Café");
    expect(screen.queryByText("Settings saved.")).toBeNull();
    expect(backend.requests.filter((r) => r.startsWith("GET"))).toHaveLength(1);
  });

  it("says a failed save failed and does not show the new values as saved", async () => {
    await openLoaded();
    backend.failWrites = true;
    type("Company name", "Typed Co");
    save();
    expect(
      await screen.findByText(
        "The settings could not be saved. Nothing was changed.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Settings saved.")).toBeNull();
    expect(screen.getByText(/Last changed by Sample Team/)).toBeTruthy();
    expect(value("Company name")).toBe("Typed Co");
  });

  it("lists the people, read-only", async () => {
    backend.people = [
      { id: "1", name: "Ana Test", email: "ana@budgify.ng" },
      { id: "2", name: null, email: "sam@budgify.ng" },
    ];
    await openLoaded();
    const list = screen.getByRole("heading", { name: "People" }).parentElement;
    expect(list?.textContent).toContain("Ana Test");
    expect(list?.textContent).toContain("sam@budgify.ng");
    expect(list?.querySelectorAll("input, button, textarea")).toHaveLength(0);
  });

  it("says when no one has signed in yet", async () => {
    backend.people = [];
    await openLoaded();
    expect(screen.getByText("No one has signed in yet.")).toBeTruthy();
  });

  it("shows a loading state, then the form", async () => {
    open();
    expect(screen.getByText("Loading settings…")).toBeTruthy();
    await screen.findByLabelText("Company name");
    expect(screen.queryByText("Loading settings…")).toBeNull();
  });

  it("shows an error with a retry when the load fails", async () => {
    backend.failSettingsLoad = true;
    open();
    await screen.findByText(/The settings could not be loaded/);
    expect(screen.queryByLabelText("Company name")).toBeNull();
    backend.failSettingsLoad = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByLabelText("Company name");
  });

  it("loads fresh each time it opens, never from an earlier visit", async () => {
    await openLoaded();
    type("Company name", "Unsaved");
    cleanup();
    backend.settings.companyName = "Changed elsewhere";
    await openLoaded();
    await waitFor(() =>
      expect(value("Company name")).toBe("Changed elsewhere"),
    );
  });

  it("shows in Spanish", async () => {
    open("es");
    await screen.findByLabelText("Nombre de la empresa");
    expect(
      screen.getByRole("heading", { name: "Configuración del negocio" }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
    expect(screen.getByText(/Último cambio de Sample Team el/)).toBeTruthy();
    type("Tasa de impuesto (%)", "150");
    save("Guardar");
    expect(
      await screen.findByText(
        "La tasa de impuesto debe ser un número de 0 a 100.",
      ),
    ).toBeTruthy();
  });
});
