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
import {
  BUSINESS_PATHS,
  PersonalStore,
  RecordsStore,
} from "../../shared/api/records-store";
import { ApiClient } from "../../shared/api/client";
import { aggregateWorkspace } from "../../shared/domain/aggregates";
import type { WorkspaceMode } from "../../shared/domain/types";
import { translate, type TranslationKey } from "../../shared/i18n";
import { createInitialState } from "../../shared/storage/seed";
import { ReportsPage } from "../../src/reports/ReportsPage";
import type { ReportSources } from "../../src/reports/use-report-data";
import { FakeBackend, stubFetch } from "./fake-backend";

const TODAY = "2026-11-23";
let backend: FakeBackend;

beforeEach(() => {
  vi.setSystemTime(new Date(`${TODAY}T12:00:00.000Z`));
  backend = stubFetch();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function makeSources() {
  const client = new ApiClient({
    getToken: () => Promise.resolve("token"),
    onSignedOut: vi.fn(),
  });
  const whenSaved = () => client.whenSaved();
  const sources: ReportSources = {
    store: new RecordsStore(client, BUSINESS_PATHS),
    settingsStore: new BusinessSettingsStore(client),
    whenSaved,
  };
  const personal: ReportSources = {
    store: new PersonalStore(client, () => "USD"),
    settingsStore: null,
    whenSaved,
  };
  return { client, sources, personal };
}

const t = (key: TranslationKey) => translate("en", key);

function page(mode: WorkspaceMode, sources: ReportSources) {
  const state = createInitialState();
  const workspace = state.workspaces[mode];
  return (
    <ReportsPage
      state={state}
      workspace={workspace}
      aggregate={aggregateWorkspace(
        workspace.loans,
        workspace.payments,
        workspace.income,
        workspace.baseCurrency,
        TODAY,
      )}
      sources={sources}
      onCsv={vi.fn()}
      onPrint={vi.fn()}
      onExport={vi.fn()}
      t={t}
    />
  );
}

function sourcesFor(mode: WorkspaceMode) {
  const made = makeSources();
  return mode === "personal" ? made.personal : made.sources;
}

function openReport(mode: WorkspaceMode, sources = sourcesFor(mode)) {
  const view = render(page(mode, sources));
  fireEvent.click(screen.getByRole("button", { name: "Loans & Income" }));
  return view;
}

const sheet = () => document.querySelector(".report-sheet");
const sheetText = () => sheet()?.textContent ?? "";
const loaded = () => waitFor(() => expect(sheet()).not.toBeNull());

const exportButtons = () =>
  screen.queryAllByRole("button", { name: /Download|Print/ });

/** Holds back matching requests until released. */
function holdRequests(matches: (method: string, path: string) => boolean) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const handle = backend.handle.bind(backend);
  backend.handle = async (url, init) => {
    if (matches(init?.method ?? "GET", url)) await gate;
    return handle(url, init);
  };
  return () => release();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("reports page", () => {
  it("starts on the loan summary and switches between reports", async () => {
    render(page("personal", sourcesFor("personal")));
    expect(sheet()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Loans & Income" }));
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Loan summary" }));
    expect(sheet()).toBeNull();
    expect(screen.getByText("Next five payments")).toBeTruthy();
  });

  it("loads Personal records on open, with markup as plain text", async () => {
    await sourcesFor("personal").store.load();
    backend.personal!.loans[0].description = "<img src=x>";
    backend.requests = [];
    openReport("personal");
    await loaded();
    for (const text of [
      "Total active debt",
      "Monthly obligations",
      "Active loans",
      "Paid-off loans",
      "Nothing to show.",
      "Recurring income",
      "One-time income",
      "Grocery installment",
      "Monthly salary",
      "$4,800.00 USD",
      "<img src=x>",
    ])
      expect(sheetText()).toContain(text);
    expect(sheet()?.querySelector("img")).toBeNull();
    expect(sheetText()).not.toContain("Casa Norte");
    expect(backend.requests).toEqual(["GET /api/personal"]);
  });

  it("shows the saved company name in Small Business", async () => {
    openReport("business");
    await loaded();
    expect(sheetText()).toContain("Casa Norte Café");
    expect(sheetText()).toContain("Coffee equipment");
    expect(sheetText()).not.toContain("hola@casa-norte.ng");
  });

  it("shows no company line when none is saved", async () => {
    backend.blankSettings();
    openReport("business");
    await loaded();
    expect(sheet()?.querySelector(".report-company")).toBeNull();
  });

  it("offers no print or export while loading or after a failure", async () => {
    backend.failSettingsLoad = true;
    openReport("business");
    expect(screen.getByRole("status")).toBeTruthy();
    expect(exportButtons()).toEqual([]);
    await screen.findByRole("alert");
    expect(exportButtons()).toEqual([]);
    expect(sheet()).toBeNull();

    backend.failSettingsLoad = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await loaded();
    expect(exportButtons()).toHaveLength(2);
  });

  it("waits for a pending save before loading the figures", async () => {
    const release = holdRequests((method) => method === "POST");
    const { client, sources } = makeSources();
    const saving = client.request("POST", "/api/income", {
      source: "Just saved",
      description: "",
      amountMinor: 100,
      dateReceived: TODAY,
      frequency: "recurring",
    });
    openReport("business", sources);
    await settle();
    expect(backend.requests).toEqual([]);

    release();
    await saving;
    await loaded();
    expect(sheetText()).toContain("Just saved");
  });

  it("ignores a load that finishes after a sign-out", async () => {
    const release = holdRequests((_, path) => path === "/api/workspace");
    const view = openReport("business");
    await settle();
    // Signing in again brings new stores; the old load must not fill them.
    backend.failSettingsLoad = true;
    view.rerender(page("business", makeSources().sources));
    release();
    await screen.findByRole("alert");
    await settle();
    expect(sheet()).toBeNull();
  });

  it("ignores a load that finishes after a workspace switch", async () => {
    const release = holdRequests((_, path) => path === "/api/workspace");
    const { sources, personal } = makeSources();
    const view = openReport("business", sources);
    await settle();
    view.rerender(page("personal", personal));
    await loaded();
    release();
    await settle();
    expect(sheetText()).toContain("Grocery installment");
    expect(sheetText()).not.toContain("Coffee equipment");
    expect(sheetText()).not.toContain("Casa Norte");
  });
});
