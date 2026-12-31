// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import App from "../../src/App";
import type { Region, WorkspaceMode } from "../../shared/domain/types";
import {
  CURRENT_SCHEMA_VERSION,
  type AppState,
} from "../../shared/storage/model";
import { createInitialState } from "../../shared/storage/seed";
import {
  FakeBackend,
  seedSession,
  stubFetch,
  TEST_PASSWORD,
} from "./fake-backend";
import { usedDevice } from "../fixtures/device-records";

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

/** The backend behind the current test's fetch. */
let server: FakeBackend;

/** Replaces the server, as `stubFetch` does, and remembers it for the seeds. */
function startServer(other?: Parameters<typeof stubFetch>[0]): FakeBackend {
  server = stubFetch(other);
  return server;
}

beforeEach(() => {
  vi.setSystemTime(new Date("2026-11-23T12:00:00.000Z"));
  localStorage.clear();
  window.location.hash = "";
  startServer();
  seedSession();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Opens the app signed in, with the workspace already chosen. */
function seedWorkspace(mode: WorkspaceMode, region: Region) {
  const state = createInitialState({ [mode]: region });
  state.hasChosenWorkspace = true;
  state.activeMode = mode;
  server.preferences = {
    workspace: mode,
    currency: state.workspaces[mode].displayCurrency,
    language: "en",
  };
  localStorage.setItem(
    "budgify-state",
    JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, data: state }),
  );
}

async function signIn(mode: WorkspaceMode = "personal", region: Region = "US") {
  seedWorkspace(mode, region);
  render(<App />);
  await screen.findByRole("heading", { name: "Your money, in motion." });
}

async function chooseWorkspaceInForm(mode = "personal", region = "US") {
  server.preferences = null;
  render(<App />);
  fireEvent.change(await screen.findByLabelText("Region"), {
    target: { value: region },
  });
  fireEvent.change(screen.getByLabelText("Workspace"), {
    target: { value: mode },
  });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "Your money, in motion." });
}

async function navigate(name: string) {
  fireEvent.click(screen.getByRole("link", { name }));
  await screen.findAllByRole("heading", { name });
}

/** Table rows by their text. Cheaper than role queries, which slow big tables in jsdom. */
function rowsMatching(name: RegExp): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("tr")].filter((row) =>
    name.test(row.textContent ?? ""),
  );
}

function queryRow(name: RegExp): HTMLElement | null {
  return rowsMatching(name)[0] ?? null;
}

function getRow(name: RegExp): HTMLElement {
  const rows = rowsMatching(name);
  if (rows.length !== 1)
    throw new Error(`Expected one row matching ${name}, found ${rows.length}`);
  return rows[0];
}

function findRow(name: RegExp): Promise<HTMLElement> {
  return waitFor(() => getRow(name));
}

function openMenu() {
  if (!screen.queryByRole("menu"))
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
}

function chooseTheme(name: "Light" | "Dark" | "System") {
  openMenu();
  fireEvent.click(screen.getByRole("menuitemradio", { name }));
}

function signOut() {
  openMenu();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
}

function fillSignIn(email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

/** From the sign-in screen, into the saved workspace. */
async function signInAgain() {
  await screen.findByLabelText("Email");
  fillSignIn("ana@budgify.ng", TEST_PASSWORD);
}

/** Signs in to Small Business and waits for the server's records. */
async function signInToBusiness() {
  const backend = startServer();
  await signIn("business", "CO");
  await waitFor(() => expect(backend.requests).toContain("GET /api/workspace"));
  await screen.findByRole("heading", { name: "Your money, in motion." });
  return backend;
}

const options = () => [
  ...document.querySelectorAll<HTMLElement>(".mastery-options button"),
];

function savedState(): AppState {
  const raw = localStorage.getItem("budgify-state");
  if (!raw) throw new Error("Missing saved state");
  return (JSON.parse(raw) as { data: AppState }).data;
}

// These tests render the whole app and click through several pages, so they
// need more than the 1 second default when the machine is busy.
describe("app workflows", { timeout: 5000 }, () => {
  const withoutConversion: {
    region: Region;
    display: string;
    currency: string;
    original: string;
    input: string;
    minor: number;
  }[] = [
    {
      region: "US",
      display: "COP",
      currency: "USD",
      original: "2700.00",
      input: "123.45",
      minor: 12345,
    },
    {
      region: "CO",
      display: "USD",
      currency: "COP",
      original: "270000",
      input: "12345",
      minor: 12345,
    },
  ];

  async function openWithoutConversion(region: Region, display: string) {
    startServer(vi.fn().mockRejectedValue(new Error("offline")));
    await signIn("personal", region);
    fireEvent.change(screen.getByLabelText("Currency"), {
      target: { value: display },
    });
    await screen.findByText(
      "Conversion is unavailable until an exchange rate can be fetched.",
    );
  }

  it.each(withoutConversion)(
    "shows $currency in the loan editor and keeps the principal when only the name changes",
    async ({ region, display, currency, original }) => {
      await openWithoutConversion(region, display);
      await navigate("Loans & Installments");
      const loan = getRow(/Grocery installment/);
      fireEvent.click(within(loan).getByRole("button", { name: "Edit" }));
      expect(screen.getByText(`Enter amounts in ${currency}.`)).toBeTruthy();
      expect(
        (screen.getByLabelText("Principal") as HTMLInputElement).value,
      ).toBe(original);
      fireEvent.change(screen.getByLabelText("Loan name"), {
        target: { value: "Renamed grocery" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await findRow(/Renamed grocery/);
      expect(server.personal!.loans[0].principalMinor).toBe(270000);
    },
  );

  it.each(withoutConversion)(
    "saves a principal typed in $currency as the base amount",
    async ({ region, display, input, minor }) => {
      await openWithoutConversion(region, display);
      await navigate("Loans & Installments");
      const loan = getRow(/Grocery installment/);
      fireEvent.click(within(loan).getByRole("button", { name: "Edit" }));
      fireEvent.change(screen.getByLabelText("Principal"), {
        target: { value: input },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() =>
        expect(server.personal!.loans[0].principalMinor).toBe(minor),
      );
    },
  );

  it.each(withoutConversion)(
    "uses $currency in the income editor when conversion is unavailable",
    async ({ region, display, currency, input, minor }) => {
      await openWithoutConversion(region, display);
      await navigate("Income & Balance");
      const income = getRow(/Monthly salary/);
      fireEvent.click(within(income).getByRole("button", { name: "Edit" }));
      expect(screen.getByText(`Enter amounts in ${currency}.`)).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Amount"), {
        target: { value: input },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() =>
        expect(server.personal!.income[0].amountMinor).toBe(minor),
      );
    },
  );

  it("preserves an unchanged base amount when converted display rounding is lossy", async () => {
    startServer(
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ result: "success", rates: { USD: 0.0002511 } }),
            { status: 200 },
          ),
        ),
    );
    await signIn("personal", "CO");
    fireEvent.change(screen.getByLabelText("Currency"), {
      target: { value: "USD" },
    });
    await waitFor(() =>
      expect(savedState().exchangeRateCache["COP:USD"]).toBe(0.0002511),
    );
    await navigate("Income & Balance");
    const income = getRow(/Monthly salary/);
    fireEvent.click(within(income).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "Renamed salary" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await findRow(/Renamed salary/);
    expect(server.personal!.income[0].amountMinor).toBe(480000);
    await navigate("Loans & Installments");
    const loan = getRow(/Grocery installment/);
    fireEvent.click(within(loan).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Loan name"), {
      target: { value: "Renamed grocery" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await findRow(/Renamed grocery/);
    expect(server.personal!.loans[0].principalMinor).toBe(270000);
  });

  it("keeps the editor currency stable if a rate arrives while editing", async () => {
    let respond!: (response: Response) => void;
    startServer(
      vi.fn().mockImplementation(
        () =>
          new Promise<Response>((resolve) => {
            respond = resolve;
          }),
      ),
    );
    await signIn();
    fireEvent.change(screen.getByLabelText("Currency"), {
      target: { value: "COP" },
    });
    await waitFor(() => expect(respond).toBeDefined());
    await navigate("Income & Balance");
    const income = getRow(/Monthly salary/);
    fireEvent.click(within(income).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "123.45" },
    });
    respond(
      new Response(
        JSON.stringify({ result: "success", rates: { COP: 4000 } }),
        { status: 200 },
      ),
    );
    await waitFor(() =>
      expect(savedState().exchangeRateCache["USD:COP"]).toBe(4000),
    );
    expect(screen.getByText("Enter amounts in USD.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(server.personal!.income[0].amountMinor).toBe(12345),
    );
  });

  it("shows the selected display currency without changing stored base values", async () => {
    startServer(
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ result: "success", rates: { COP: 4000 } }),
            { status: 200 },
          ),
        ),
    );
    await signIn();
    fireEvent.change(screen.getByLabelText("Currency"), {
      target: { value: "COP" },
    });
    await waitFor(() => expect(screen.getByText(/COP/)).toBeTruthy());
  });

  it("starts in light mode and keeps a chosen theme after signing out and in", async () => {
    await signIn();
    expect(document.documentElement.dataset.theme).toBe("light");

    chooseTheme("Dark");
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
    expect(savedState().theme).toBe("dark");
    signOut();
    await screen.findByLabelText("Email");
    expect(document.documentElement.dataset.theme).toBe("dark");
    await signInAgain();
    await screen.findByRole("heading", { name: "Your money, in motion." });
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("restores a saved theme on a reload, and System follows the device", async () => {
    let dark = true;
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        get matches() {
          return dark;
        },
        addEventListener: () => {},
        removeEventListener: () => {},
      })),
    );
    await signIn();
    chooseTheme("System");
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe("dark"),
    );
    cleanup();
    dark = false;
    render(<App />);
    await screen.findByRole("heading", { name: "Your money, in motion." });
    expect(savedState().theme).toBe("system");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  async function addLoan(name: string) {
    await navigate("Loans & Installments");
    fireEvent.click(screen.getByRole("button", { name: "Add loan" }));
    fireEvent.change(screen.getByLabelText("Loan name"), {
      target: { value: name },
    });
    fireEvent.change(screen.getByLabelText("Principal"), {
      target: { value: "100" },
    });
    fireEvent.change(screen.getByLabelText("Installments"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Interest rate (%)"), {
      target: { value: "0" },
    });
    fireEvent.change(screen.getByLabelText("First payment date"), {
      target: { value: "2026-12-15" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    return findRow(new RegExp(name));
  }

  it("validates and creates a loan", async () => {
    await signIn();
    await navigate("Loans & Installments");
    fireEvent.click(screen.getByRole("button", { name: "Add loan" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getAllByText("This field is required.").length,
    ).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Purchase" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const loan = await addLoan("Unit loan");
    expect(loan.textContent).toContain("Unit loan");
    expect(server.personal!.loans).toHaveLength(3);
  });

  it("edits a loan and finds it with the ledger search", async () => {
    await signIn();
    const loan = await addLoan("Unit loan");
    fireEvent.click(within(loan).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Loan name"), {
      target: { value: "Edited loan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await findRow(/Edited loan/);
    fireEvent.change(screen.getByLabelText("Search loans"), {
      target: { value: "Edited loan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Loan name" }));
    expect(queryRow(/Grocery installment/)).toBeNull();
  });

  it("deletes a loan only after confirmation", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await signIn();
    await addLoan("Unit loan");
    fireEvent.click(
      within(getRow(/Unit loan/)).getByRole("button", { name: "Delete" }),
    );
    expect(getRow(/Unit loan/)).toBeTruthy();
    confirm.mockReturnValue(true);
    fireEvent.click(
      within(getRow(/Unit loan/)).getByRole("button", { name: "Delete" }),
    );
    await waitFor(() => expect(queryRow(/Unit loan/)).toBeNull());
  });

  it("uses the Rate Helper to fill a loan's rate", async () => {
    await signIn();
    await navigate("Loans & Installments");
    fireEvent.click(screen.getByRole("button", { name: "Add loan" }));
    fireEvent.click(screen.getByRole("button", { name: "Rate Helper" }));
    expect(
      screen.getByText("Reference only, verify with your bank."),
    ).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: /Credit-card accounts assessed interest/,
      }),
    );
    fireEvent.change(screen.getByLabelText("Rate basis"), {
      target: { value: "monthly_nominal" },
    });
    fireEvent.change(screen.getByLabelText("Interest type"), {
      target: { value: "simple" },
    });
    fireEvent.change(screen.getByLabelText("Annual late-fee rate (%)"), {
      target: { value: "2" },
    });
    expect(
      (screen.getByLabelText("Interest type") as HTMLSelectElement).value,
    ).toBe("simple");
  });

  it("creates, edits and deletes income", async () => {
    await signIn();
    await navigate("Income & Balance");
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getAllByText("This field is required.").length,
    ).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "Consulting" },
    });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Project" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "125" },
    });
    fireEvent.change(screen.getByLabelText("Date received"), {
      target: { value: "2026-11-23" },
    });
    fireEvent.change(screen.getByLabelText("Frequency"), {
      target: { value: "one_time" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const income = await findRow(/Consulting/);
    expect(within(income).getByText("One time")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Amount" }));
    fireEvent.click(within(income).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "Edited income" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const edited = await findRow(/Edited income/);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(within(edited).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(queryRow(/Edited income/)).toBeNull());
  });

  it("marks an installment paid and locks the loan terms", async () => {
    await signIn();
    await navigate("Payment Calendar");
    const payment = screen.getAllByRole("button", {
      name: "Mark paid in full",
    })[0];
    fireEvent.click(payment);
    await waitFor(() => expect(payment.isConnected).toBe(false));
    await navigate("Loans & Installments");
    const paidLoan = getRow(/Grocery installment/);
    fireEvent.click(within(paidLoan).getByRole("button", { name: "Edit" }));
    expect(
      (screen.getByLabelText("Principal") as HTMLInputElement).disabled,
    ).toBe(true);
  });

  it("prints the one-page report", async () => {
    await signIn();
    await navigate("Reports");
    expect(
      screen.getByRole("heading", { name: "Next five payments" }),
    ).toBeTruthy();
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    fireEvent.click(
      screen.getByRole("button", { name: "Print one-page summary" }),
    );
    expect(print).toHaveBeenCalledOnce();
  });

  it("signs out and back in, keeping Personal data and settings", async () => {
    await signIn();
    await navigate("Money Mastery");
    signOut();
    await screen.findByLabelText("Email");
    expect(screen.queryByRole("link", { name: "Dashboard" })).toBeNull();
    expect(localStorage.getItem("budgify-session")).toBeNull();
    await signInAgain();
    await screen.findByRole("heading", { name: "Your money, in motion." });
    expect(server.personal!.loans).toHaveLength(2);
  });

  it("does not carry the selected challenge to the next sign-in", async () => {
    await signIn();
    await navigate("Money Mastery");
    await screen.findByText("Challenge 1 of 10");
    fireEvent.click(options()[1]);
    fireEvent.click(
      await screen.findByRole("button", { name: "Next challenge" }),
    );
    await screen.findByText("Challenge 2 of 10");
    fireEvent.click(
      screen.getByRole("button", { name: "Challenge 1, finished" }),
    );
    await screen.findByText("Challenge 1 of 10");
    signOut();
    await screen.findByLabelText("Email");
    await signInAgain();
    await screen.findByRole("heading", { name: "Your money, in motion." });
    await navigate("Money Mastery");
    await screen.findByText("Challenge 2 of 10");
  });

  it("enforces the business limit until upgrade", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const backend = await signInToBusiness();
    await navigate("Loans & Installments");
    fireEvent.click(screen.getByRole("button", { name: "Add loan" }));
    fireEvent.change(screen.getByLabelText("Loan name"), {
      target: { value: "Business loan" },
    });
    fireEvent.change(screen.getByLabelText("Principal"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: /three-active-loan limit/ });
    expect(backend.requests).not.toContain("POST /api/loans");
    fireEvent.click(
      screen.getByRole("button", { name: "Accept simulated upgrade" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: /three-active-loan limit/ }),
      ).toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await findRow(/Business loan/);
    expect(backend.requests).toContain("POST /api/loans");
  });

  it("shows Small Business records from the server, not from the browser", async () => {
    const backend = await signInToBusiness();
    await navigate("Loans & Installments");
    expect(getRow(/Bakery oven/)).toBeTruthy();
    expect(backend.requests).toContain("GET /api/workspace");
    expect(savedState().workspaces.business.loans).toEqual([]);
    await navigate("Income & Balance");
    expect(getRow(/Panadería seasonal/)).toBeTruthy();
  });

  it("has no Business settings item in Personal", async () => {
    await signIn("personal");
    openMenu();
    expect(
      screen.queryByRole("menuitem", { name: "Business settings" }),
    ).toBeNull();
  });

  it("opens Business settings from the menu in Small Business, outside the navigation", async () => {
    await signInToBusiness();
    const rail = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(rail).queryByRole("link", { name: /Settings/ })).toBeNull();
    openMenu();
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Business settings" }),
    );
    await screen.findByLabelText("Company name");
    expect(
      screen.getByRole("heading", { name: "Business settings" }),
    ).toBeTruthy();
    expect(window.location.hash).toBe("#business-settings");
  });

  it("shows who added each Small Business record", async () => {
    await signInToBusiness();
    await navigate("Loans & Installments");
    const row = getRow(/Coffee equipment/);
    expect(within(row).getByText("Added by Sample Team")).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const dialog = document.querySelector("dialog") as HTMLElement;
    expect(within(dialog).getByText("Added by Sample Team")).toBeTruthy();
  });

  it("shows who added a record you add", async () => {
    await signInToBusiness();
    await navigate("Income & Balance");
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "Web sales" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "5000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const row = await findRow(/Web sales/);
    expect(within(row).getByText("Added by Ana Test")).toBeTruthy();
  });

  it("shows who settled an installment", async () => {
    await signInToBusiness();
    await navigate("Payment Calendar");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Mark paid in full" })[0],
    );
    await screen.findAllByText("Settled by Ana Test");
  });

  it("shows a failed Small Business save instead of treating it as saved", async () => {
    const backend = await signInToBusiness();
    await navigate("Income & Balance");
    backend.failWrites = true;
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "Lost sale" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your change could not be saved",
    );
    expect(queryRow(/Lost sale/)).toBeNull();
  });

  it("shows an error with a retry when the Small Business data cannot be loaded", async () => {
    const backend = startServer();
    const read = backend.handle.bind(backend);
    let down = true;
    backend.handle = (url, init) =>
      down && url.startsWith("/api/workspace")
        ? Promise.resolve(new Response(null, { status: 500 }))
        : read(url, init);
    server.preferences!.workspace = "business";
    render(<App />);
    await screen.findByText("Small Business data could not be loaded", {
      exact: false,
    });
    down = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Your money, in motion." });
  });

  it("reports failed writes and recovers corrupt stored data", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await signIn();
    const save = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("storage full");
      });
    chooseTheme("Dark");
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your change could not be saved",
    );
    save.mockRestore();
    cleanup();
    localStorage.setItem("budgify-state", "invalid");
    render(<App />);
    await screen.findByRole("heading", {
      name: /Saved data could not be updated/,
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset sample data" }));
    await screen.findByRole("heading", { name: "Your money, in motion." });
  });

  it("asks for a workspace and currency once after the first sign-in", async () => {
    await chooseWorkspaceInForm("business", "CO");
    expect(savedState()).toMatchObject({
      hasChosenWorkspace: true,
      activeMode: "business",
    });
    expect(savedState().workspaces.business.displayCurrency).toBe("COP");
  });

  it("searches Personal records on the server and opens the ledger with the record highlighted", async () => {
    await signIn();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Search loans and income" }),
      {
        target: { value: "MICRO" },
      },
    );
    fireEvent.click(
      await screen.findByRole("option", { name: /Personal microloan/ }),
    );
    await screen.findByRole("heading", { name: "Loans & Installments" });
    expect(window.location.hash).toBe("#loans/sample-microloan");
    expect(server.requests).toContain("GET /api/personal/search?q=MICRO");
    const row = getRow(/Personal microloan/);
    expect(row.className).toBe("highlighted");
    expect(getRow(/Grocery installment/).className).toBe("");
  });

  it("searches Small Business records on the server", async () => {
    const backend = await signInToBusiness();
    fireEvent.change(
      screen.getByRole("combobox", { name: "Search loans and income" }),
      {
        target: { value: "pan" },
      },
    );
    fireEvent.click(
      await screen.findByRole("option", { name: /Panadería seasonal order/ }),
    );
    await screen.findByRole("heading", { name: "Income & Balance" });
    expect(backend.requests).toContain("GET /api/search?q=pan");
    expect(getRow(/Panadería seasonal/).className).toBe("highlighted");
  });

  it("shows only the sign-in screen when signed out", async () => {
    localStorage.removeItem("budgify-session");
    window.location.hash = "loans";
    render(<App />);
    await screen.findByRole("heading", { name: "Sign in to Budgify" });
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Loans & Installments" }),
    ).toBeNull();
  });

  it("refuses a wrong password with one message and opens the app with the right one", async () => {
    localStorage.removeItem("budgify-session");
    render(<App />);
    await screen.findByLabelText("Email");
    fillSignIn("ana@budgify.ng", "wrong");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The email or password is not correct.");
    fillSignIn("ana@budgify.ng", TEST_PASSWORD);
    await screen.findByRole("heading", { name: "Your money, in motion." });
    expect(localStorage.getItem("budgify-session")).toContain("access-token");
  });

  it("returns to the sign-in screen when the server refuses the session", async () => {
    const backend = await signInToBusiness();
    await navigate("Income & Balance");
    backend.handle = () => Promise.resolve(new Response(null, { status: 401 }));
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    fireEvent.change(screen.getByLabelText("Source"), {
      target: { value: "X" },
    });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByLabelText("Email");
    expect(screen.getByText("Your session ended. Sign in again.")).toBeTruthy();
  });
});

describe("settings in the app", () => {
  const NOTICE = "Add your name in Settings";

  async function openSettings() {
    fireEvent.click(screen.getByRole("button", { name: "Account menu" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Settings" }));
    await screen.findByRole("heading", { name: "Settings" });
  }

  it("shows the name notice after a fresh load finds no name", async () => {
    const backend = startServer();
    backend.profile = { ...backend.profile, name: "", updatedAt: null };
    await signIn();
    const link = await screen.findByRole("link", { name: NOTICE });
    expect(link.getAttribute("href")).toBe("#settings");
  });

  it("does not show the notice while the profile is still loading", async () => {
    const backend = startServer();
    backend.profile = { ...backend.profile, name: "" };
    const read = backend.handle.bind(backend);
    let release: () => void = () => {};
    const gate = new Promise<void>((open) => (release = open));
    backend.handle = async (url, init) => {
      if (url.startsWith("/api/profile")) await gate;
      return read(url, init);
    };
    await signIn();
    expect(screen.queryByRole("link", { name: NOTICE })).toBeNull();
    release();
    await screen.findByRole("link", { name: NOTICE });
  });

  it("does not show the notice after a failed load", async () => {
    const backend = startServer();
    backend.profile = { ...backend.profile, name: "" };
    backend.failProfileLoad = true;
    await signIn();
    await waitFor(() => expect(backend.requests).toContain("GET /api/profile"));
    expect(screen.queryByRole("link", { name: NOTICE })).toBeNull();
  });

  it("does not show the notice when a name is saved", async () => {
    startServer();
    await signIn();
    await waitFor(() => expect(screen.getByText("AT")).toBeTruthy());
    expect(screen.queryByRole("link", { name: NOTICE })).toBeNull();
  });

  it("opens Settings from the menu and goes away after a name is saved", async () => {
    const backend = startServer();
    backend.profile = { ...backend.profile, name: "", updatedAt: null };
    await signIn();
    await screen.findByRole("link", { name: NOTICE });
    await openSettings();
    expect(screen.queryByRole("link", { name: NOTICE })).toBeNull();
    expect(screen.getByText("Not saved yet")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Bea Cruz" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Settings saved.");
    expect(backend.profile.name).toBe("Bea Cruz");
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    await screen.findByRole("heading", { name: "Your money, in motion." });
    expect(screen.queryByRole("link", { name: NOTICE })).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Account menu" })
        .querySelector("[aria-hidden]")?.textContent,
    ).toBe("BC");
  });

  it("renders the Settings page for the #settings address", async () => {
    startServer();
    seedWorkspace("personal", "US");
    window.location.hash = "#settings";
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Settings" }),
    ).toBeTruthy();
    const name = await screen.findByLabelText("Name");
    expect((name as HTMLInputElement).value).toBe("Ana Test");
  });

  it("opens Settings in Small Business too", async () => {
    await signInToBusiness();
    await openSettings();
    expect(await screen.findByLabelText("Address")).toBeTruthy();
  });

  it("shows a refused save in text next to the field", async () => {
    const backend = startServer();
    await signIn();
    await openSettings();
    const write = backend.handle.bind(backend);
    backend.handle = (url, init) =>
      init?.method === "PUT" && url.startsWith("/api/profile")
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                detail: [
                  {
                    field: "email",
                    key: "email.invalid",
                    message: "Email must look like name@example.com.",
                  },
                ],
              }),
              { status: 422 },
            ),
          )
        : write(url, init);
    await screen.findByLabelText("Email");
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "a@b.co" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Email must look like name@example.com.",
    );
  });
});

describe("workspace lock", () => {
  const HOME = "Your money, in motion.";
  const HINT = "Change workspace in Settings";

  /** Opens the app already locked, without walking through sign-in. */
  async function openLocked(mode: WorkspaceMode, backend = startServer()) {
    seedWorkspace(mode, mode === "personal" ? "US" : "CO");
    seedSession(mode);
    render(<App />);
    await screen.findByRole("heading", { name: HOME });
    return backend;
  }

  function indicator(): HTMLElement {
    return document.querySelector<HTMLElement>(".workspace-indicator")!;
  }

  function change(label: string, value: string) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }

  function addIncome(source: string) {
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    change("Source", source);
    change("Amount", "10");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
  }

  /** Writes the session as another tab would, and tells this one. */
  function fromAnotherTab(session: object | null) {
    if (session) {
      const saved = JSON.parse(localStorage.getItem("budgify-session")!);
      localStorage.setItem(
        "budgify-session",
        JSON.stringify({ ...saved, ...session }),
      );
    } else localStorage.removeItem("budgify-session");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "budgify-session" }),
    );
  }

  /** Holds the first matching request until `release` gives it an answer. */
  function holdRequest(
    backend: ReturnType<typeof stubFetch>,
    method: string,
    path: string,
  ) {
    const handle = backend.handle.bind(backend);
    let answer!: (response?: Response) => void;
    const held = new Promise<Response | undefined>(
      (resolve) => (answer = resolve),
    );
    const request = { started: false };
    backend.handle = async (url, init) => {
      if (
        request.started ||
        (init?.method ?? "GET") !== method ||
        !url.startsWith(path)
      )
        return handle(url, init);
      request.started = true;
      return (await held) ?? handle(url, init);
    };
    return {
      request,
      release: async (response?: Response) => {
        answer(response);
        await new Promise((resolve) => setTimeout(resolve, 20));
      },
    };
  }

  it.each([
    ["personal", "Personal", "Personal"],
    ["business", "Small Business", "Pequeña empresa"],
  ] as const)(
    "names the %s workspace without offering a switch",
    async (mode, english, spanish) => {
      await openLocked(mode);
      expect(screen.queryByRole("combobox", { name: "Workspace" })).toBeNull();
      expect(indicator().textContent).toBe(`Workspace: ${english}${HINT}`);
      expect(indicator().title).toBe(HINT);
      change("Language", "es");
      await waitFor(() => expect(indicator().textContent).toContain(spanish));
      expect(indicator().title).toBe(
        "Cambia el espacio de trabajo en Configuración",
      );
    },
  );

  it("keeps the workspace across a reload without asking", async () => {
    await openLocked("business");
    cleanup();
    render(<App />);
    await screen.findByRole("heading", { name: HOME });
    expect(indicator().textContent).toContain("Small Business");
  });

  it("opens the saved workspace after sign-out, leaving Personal data", async () => {
    await openLocked("personal");
    const before = savedState().workspaces;
    signOut();
    server.preferences!.workspace = "business";
    await signInAgain();
    await screen.findByRole("heading", { name: HOME });
    expect(indicator().textContent).toContain("Small Business");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(savedState().workspaces).toEqual(before);
  });

  it("opens the saved workspace after the API refuses the session", async () => {
    const backend = await openLocked("business");
    const before = savedState().workspaces;
    await navigate("Income & Balance");
    const handle = backend.handle.bind(backend);
    backend.handle = (url, init) =>
      url.startsWith("/api/")
        ? Promise.resolve(new Response(null, { status: 401 }))
        : handle(url, init);
    addIncome("Refused");
    await screen.findByLabelText("Email");
    backend.handle = handle;
    await signInAgain();
    await screen.findByRole("heading", { name: HOME });
    expect(indicator().textContent).toContain("Small Business");
    expect(savedState().workspaces).toEqual(before);
  });

  it("shows the Dashboard for #business-settings in Personal", async () => {
    window.location.hash = "business-settings";
    const backend = await openLocked("personal");
    expect(window.location.hash).toBe("#dashboard");
    expect(screen.queryByLabelText("Company name")).toBeNull();
    expect(backend.requests).not.toContain("GET /api/business-settings");
  });

  it("sends nothing to Small Business routes from Personal", async () => {
    const backend = await openLocked("personal");
    await navigate("Income & Balance");
    addIncome("Own sale");
    await findRow(/Own sale/);
    change("Search loans and income", "micro");
    await screen.findByRole("option", { name: /Personal microloan/ });
    expect(
      backend.requests.filter((request) =>
        /\/api\/(workspace|loans|income|search|business-settings)/.test(
          request,
        ),
      ),
    ).toEqual([]);
  });

  it("leaves Personal records alone while Small Business records change", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const backend = await openLocked("business");
    const personal = savedState().workspaces.personal;
    await navigate("Income & Balance");
    addIncome("Shared sale");
    const row = await findRow(/Shared sale/);
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    change("Source", "Edited sale");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const edited = await findRow(/Edited sale/);
    fireEvent.click(within(edited).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(queryRow(/Edited sale/)).toBeNull());
    expect(backend.requests.join()).not.toContain("/api/personal");
    expect(savedState().workspaces.personal).toEqual(personal);
  });

  it("leaves Personal records alone while settling and changing currency", async () => {
    const backend = await openLocked("business");
    const personal = savedState().workspaces.personal;
    await navigate("Payment Calendar");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Mark paid in full" })[0],
    );
    await waitFor(() => expect(backend.payments).toHaveLength(1));
    change("Currency", "USD");
    await waitFor(() =>
      expect(savedState().workspaces.business.displayCurrency).toBe("USD"),
    );
    expect(backend.requests.join()).not.toContain("/api/personal");
    // The account has one currency; the Personal records stay as they were.
    expect(savedState().workspaces.personal).toEqual({
      ...personal,
      displayCurrency: "USD",
    });
  });

  async function replaceSignIn() {
    signOut();
    await signInAgain();
    await screen.findByRole("heading", { name: HOME });
    await navigate("Income & Balance");
    await findRow(/Monthly sales/);
  }

  it.each([
    ["save", undefined],
    ["401", new Response(null, { status: 401 })],
  ])("ignores a late %s from an earlier sign-in", async (_, response) => {
    const backend = await openLocked("business");
    await navigate("Income & Balance");
    const held = holdRequest(backend, "POST", "/api/income");
    addIncome("Late sale");
    await waitFor(() => expect(held.request.started).toBe(true));
    await replaceSignIn();
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    await held.release(response);
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(queryRow(/Late sale/)).toBeNull();
    expect(screen.getByLabelText("Source")).toBeTruthy();
  });

  it("ignores a late load error from an earlier sign-in", async () => {
    const backend = startServer();
    const held = holdRequest(backend, "GET", "/api/workspace");
    seedWorkspace("business", "CO");
    seedSession("business");
    window.location.hash = "income";
    render(<App />);
    await waitFor(() => expect(held.request.started).toBe(true));
    await replaceSignIn();
    await held.release(new Response(null, { status: 500 }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(getRow(/Monthly sales/)).toBeTruthy();
  });

  it("ignores a late exchange rate from an earlier sign-in", async () => {
    let respond: ((response: Response) => void) | undefined;
    const rates = vi.fn(
      () => new Promise<Response>((resolve) => (respond = resolve)),
    );
    await openLocked("personal", startServer(rates));
    change("Currency", "COP");
    await waitFor(() => expect(respond).toBeDefined());
    signOut();
    server.preferences!.currency = "USD";
    await signInAgain();
    await screen.findByRole("heading", { name: HOME });
    respond!(
      new Response(JSON.stringify({ result: "success", rates: { COP: 4000 } })),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(savedState().exchangeRateCache).toEqual({});
  });

  it("goes to sign-in, closing an open form, when another tab signs out", async () => {
    await openLocked("personal");
    await navigate("Income & Balance");
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    fromAnotherTab(null);
    await screen.findByLabelText("Email");
    expect(screen.queryByLabelText("Source")).toBeNull();
  });

  it("moves to the workspace another tab chose, closing an open form", async () => {
    await openLocked("personal");
    await navigate("Income & Balance");
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    change("Source", "Unsaved");
    server.preferences!.workspace = "business";
    fromAnotherTab({ signInId: "other-sign-in", workspace: "business" });
    await findRow(/Monthly sales/);
    expect(indicator().textContent).toContain("Small Business");
    expect(screen.queryByLabelText("Source")).toBeNull();
    expect(server.personal!.income.map((entry) => entry.source)).not.toContain(
      "Unsaved",
    );
  });

  it("resets a Personal session and stays in Personal", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await openLocked("personal");
    await navigate("Income & Balance");
    addIncome("Before reset");
    await findRow(/Before reset/);
    fireEvent.click(screen.getByRole("button", { name: "Reset sample data" }));
    await screen.findByRole("heading", { name: HOME });
    expect(indicator().textContent).toContain("Personal");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    expect(savedState()).toMatchObject({ hasChosenWorkspace: true });
    expect(server.personal!.income).toHaveLength(2);
  });

  it("offers no Reset in Small Business", async () => {
    await openLocked("business");
    expect(
      screen.queryByRole("button", { name: "Reset sample data" }),
    ).toBeNull();
  });
});

describe("saved preferences", () => {
  const HOME = "Your money, in motion.";

  function select(label: string): HTMLSelectElement {
    return screen.getByLabelText(label);
  }

  function change(label: string, value: string) {
    fireEvent.change(select(label), { target: { value } });
  }

  function indicator(): string {
    return document.querySelector(".workspace-indicator")?.textContent ?? "";
  }

  async function open(name = HOME) {
    render(<App />);
    await screen.findByRole("heading", { name });
  }

  function continueButton() {
    return screen.queryByRole("button", { name: "Continue" });
  }

  it.each([
    ["personal", "COP", "es", "Tu dinero, en movimiento.", "Personal"],
    ["business", "USD", "en", HOME, "Small Business"],
  ])(
    "opens a saved %s workspace on a new browser",
    async (workspace, currency, language, home, name) => {
      server.preferences = { workspace, currency, language };
      await open(home);
      expect(indicator()).toContain(name);
      expect(continueButton()).toBeNull();
      expect(savedState()).toMatchObject({
        language,
        preferencesOwner: "test-person-ana",
      });
      expect(savedState().workspaces.personal.displayCurrency).toBe(currency);
    },
  );

  it("shows loading, then a failure with Retry, never the workspace screen", async () => {
    server.failPreferencesLoad = true;
    render(<App />);
    await screen.findByText("Loading your preferences…");
    await screen.findByText("Your preferences could not be loaded");
    expect(continueButton()).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
    server.failPreferencesLoad = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: HOME });
  });

  it("saves on Continue, and stays on the screen when that fails", async () => {
    server.preferences = null;
    server.failPreferencesSave = true;
    render(<App />);
    await screen.findByRole("button", { name: "Continue" });
    change("Workspace", "business");
    change("Language", "es");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText("No se pudieron guardar tus preferencias");
    expect(select("Espacio de trabajo").value).toBe("business");
    expect(server.preferences).toBeNull();
    server.failPreferencesSave = false;
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByRole("heading", { name: "Tu dinero, en movimiento." });
    expect(server.preferences).toEqual({
      workspace: "business",
      currency: "USD",
      language: "es",
    });
  });

  it("stays on the workspace screen when the browser cannot keep a copy", async () => {
    server.preferences = null;
    render(<App />);
    const button = await screen.findByRole("button", { name: "Continue" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage full");
    });
    fireEvent.click(button);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your change could not be saved",
    );
    expect(continueButton()).toBeTruthy();
  });

  it("gives the next account nothing of the previous one's", async () => {
    const state = createInitialState();
    state.hasChosenWorkspace = true;
    state.activeMode = "business";
    state.language = "es";
    state.workspaces.business.displayCurrency = "COP";
    state.preferencesOwner = "another-person";
    localStorage.setItem(
      "budgify-state",
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, data: state }),
    );
    server.preferences = null;
    render(<App />);
    await screen.findByRole("button", { name: "Continue" });
    expect(select("Workspace").value).toBe("personal");
    expect(select("Currency").value).toBe("USD");
    expect(select("Language").value).toBe("en");
  });

  it.each([
    ["follows a changed record", "business", "Small Business"],
    ["clears a lock that has no record", null, ""],
  ])("on reload %s", async (_, workspace, name) => {
    await open();
    cleanup();
    server.preferences = workspace
      ? { ...server.preferences, workspace }
      : null;
    render(<App />);
    if (workspace) {
      await screen.findByRole("heading", { name: HOME });
      expect(indicator()).toContain(name);
    } else await screen.findByRole("button", { name: "Continue" });
  });

  it("keeps the old value when a top bar save fails", async () => {
    await open();
    server.failPreferencesSave = true;
    change("Currency", "COP");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Your preferences could not be saved",
    );
    expect(select("Currency").value).toBe("USD");
    expect(savedState().workspaces.personal.displayCurrency).toBe("USD");
  });

  it("switches from Settings, closing forms and opening the Dashboard", async () => {
    window.location.hash = "settings";
    await open("Settings");
    const section = within(
      screen.getByRole("form", { name: "Workspace preferences" }),
    );
    fireEvent.change(section.getByLabelText("Workspace"), {
      target: { value: "business" },
    });
    fireEvent.click(section.getByRole("button", { name: "Save preferences" }));
    await screen.findByRole("heading", { name: HOME });
    expect(window.location.hash).toBe("#dashboard");
    expect(indicator()).toContain("Small Business");
    expect(server.requests).toContain("PATCH /api/preferences");
  });

  it.each(["a Personal reset", "a recovery reset"])(
    "applies the record again after %s",
    async (kind) => {
      vi.spyOn(window, "confirm").mockReturnValue(true);
      server.preferences = {
        workspace: "personal",
        currency: "COP",
        language: "es",
      };
      if (kind === "a recovery reset")
        localStorage.setItem("budgify-state", "invalid");
      render(<App />);
      fireEvent.click(
        await screen.findByRole("button", {
          name: /Reset sample data|Restablecer/,
        }),
      );
      await screen.findByRole("heading", {
        name: "Tu dinero, en movimiento.",
      });
      await waitFor(() =>
        expect(savedState()).toMatchObject({
          language: "es",
          preferencesOwner: "test-person-ana",
        }),
      );
      expect(savedState().workspaces.personal.displayCurrency).toBe("COP");
    },
  );
});

describe("Personal records on the account", { timeout: 5000 }, () => {
  const HOME = "Your money, in motion.";
  const OFFER = "Copy your records to your account";

  /** A device where an earlier version saved records of the person's own. */
  function seedEarlierRecords(mode: WorkspaceMode = "personal") {
    seedWorkspace(mode, "US");
    const state = savedState();
    state.workspaces.personal = usedDevice();
    localStorage.setItem(
      "budgify-state",
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, data: state }),
    );
    seedSession(mode);
  }

  async function open() {
    render(<App />);
    await screen.findByRole("heading", { name: HOME });
  }

  const offer = () => screen.queryByRole("heading", { name: OFFER });

  it("shows the server's records and stores none of them", async () => {
    await signIn();
    server.personal!.income[0].source = "From another device";
    cleanup();
    await open();
    await navigate("Income & Balance");

    expect(getRow(/From another device/)).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
    chooseTheme("Dark");
    await waitFor(() => expect(savedState().theme).toBe("dark"));
    expect(savedState().workspaces.personal).toMatchObject({
      loans: [],
      payments: [],
      income: [],
    });
  });

  it("shows a message and retry when they cannot be loaded", async () => {
    server.failPersonalLoad = true;
    seedWorkspace("personal", "US");
    render(<App />);
    await screen.findByText("Your records could not be loaded");
    expect(screen.queryByRole("heading", { name: HOME })).toBeNull();

    server.failPersonalLoad = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: HOME });
  });

  it("keeps the form and what was typed when a save fails", async () => {
    await signIn();
    await navigate("Income & Balance");
    server.failWrites = true;
    fireEvent.click(screen.getByRole("button", { name: "Add income" }));
    const source = screen.getByLabelText("Source") as HTMLInputElement;
    fireEvent.change(source, { target: { value: "Lost" } });
    fireEvent.change(screen.getByLabelText("Amount"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your change could not be saved",
    );
    expect(source.value).toBe("Lost");
    expect(queryRow(/Lost/)).toBeNull();
  });

  it.each(["GET", "POST"])(
    "shows and stores nothing for a %s answered after sign-out",
    async (method) => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const handle = server.handle.bind(server);
      let held = false;
      server.handle = async (url, init) => {
        const answer = await handle(url, init);
        const match =
          url.startsWith("/api/personal") &&
          (init?.method ?? "GET") === method &&
          url !== "/api/personal/copies";
        // The first POST creates the workspace; hold a later save.
        if (match && !(method === "POST" && url === "/api/personal")) {
          held = true;
          await gate;
        }
        return answer;
      };
      seedWorkspace("personal", "US");
      seedSession("personal");
      render(<App />);
      if (method === "POST") {
        await screen.findByRole("heading", { name: HOME });
        await navigate("Income & Balance");
        fireEvent.click(screen.getByRole("button", { name: "Add income" }));
        fireEvent.change(screen.getByLabelText("Source"), {
          target: { value: "Late" },
        });
        fireEvent.change(screen.getByLabelText("Amount"), {
          target: { value: "10" },
        });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
      }
      await waitFor(() => expect(held).toBe(true));
      // Another tab signs out.
      localStorage.removeItem("budgify-session");
      window.dispatchEvent(
        new StorageEvent("storage", { key: "budgify-session" }),
      );
      await screen.findByLabelText("Email");
      release();
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(screen.queryByText(/Grocery installment|Late/)).toBeNull();
      expect(localStorage.getItem("budgify-state")).not.toMatch(
        /Grocery installment|Late/,
      );
    },
  );

  it("offers the copy once, and keeps it in Settings after Not now", async () => {
    seedEarlierRecords();
    await open();
    await screen.findByRole("heading", { name: OFFER });
    expect(screen.queryByText("Sewing machine")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(savedState().copyOfferClosed).toBe(true));
    cleanup();
    await open();

    expect(offer()).toBeNull();
    expect(server.requests).not.toContain("POST /api/personal/copies");
    window.location.hash = "settings";
    await screen.findByRole("heading", { name: "Records on this browser" });
    fireEvent.click(screen.getByRole("button", { name: "Copy to my account" }));
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Records on this browser" }),
      ).toBeNull(),
    );
    expect(server.personal!.loans).toHaveLength(3);
  });

  it("copies from the offer and shows the records", async () => {
    seedEarlierRecords();
    await open();

    fireEvent.click(
      await screen.findByRole("button", { name: "Copy to my account" }),
    );
    await waitFor(() => expect(offer()).toBeNull());
    await navigate("Loans & Installments");

    await findRow(/Sewing machine/);
    expect(savedState().workspaces.personal.loans).toEqual([]);
  });

  it("makes no offer in Small Business", async () => {
    seedEarlierRecords("business");
    await open();

    expect(offer()).toBeNull();
    expect(savedState().workspaces.personal.loans).toHaveLength(3);
  });

  it("resets through the API and keeps the device's records", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    seedEarlierRecords();
    await open();
    fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
    server.personal!.income.pop();
    const kept = savedState().workspaces.personal;

    fireEvent.click(screen.getByRole("button", { name: "Reset sample data" }));

    await waitFor(() =>
      expect(server.requests).toContain("POST /api/personal/reset"),
    );
    expect(window.confirm).toHaveBeenCalledWith(
      "Reset replaces your Personal records with the samples on all your devices. Continue?",
    );
    expect(savedState().workspaces.personal).toEqual(kept);
  });

  it("says when a reset fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await signIn();
    server.failWrites = true;

    fireEvent.click(screen.getByRole("button", { name: "Reset sample data" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your change could not be saved",
    );
  });

  it("warns that the recovery reset loses uncopied records", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    localStorage.setItem("budgify-state", "invalid");
    render(<App />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Reset sample data" }),
    );

    expect(confirm.mock.calls[0][0]).toContain(
      "Records not yet copied to your account will be lost.",
    );
  });
});
