// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import App from "../../src/App";
import { CURRENT_SCHEMA_VERSION } from "../../shared/storage/model";
import { createInitialState } from "../../shared/storage/seed";
import { seedSession, stubFetch } from "./fake-backend";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const SETTINGS = {
  name: "Private Name",
  address: "Private Street 1",
  email: "private@budgify.ng",
  phone: "+000 111",
};

// jsdom's Blob has no text().
function readText(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}

it.each(["personal", "business"] as const)(
  "never puts personal settings on the %s report or its CSV",
  async (mode) => {
    vi.setSystemTime(new Date("2026-11-23T12:00:00.000Z"));
    localStorage.clear();
    const state = createInitialState("2026-11-23");
    state.hasChosenWorkspace = true;
    state.activeMode = mode;
    localStorage.setItem(
      "budgify-state",
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, data: state }),
    );
    window.location.hash = "reports";
    const backend = stubFetch();
    backend.profile = { ...SETTINGS, updatedAt: null };
    seedSession();
    const files: Blob[] = [];
    URL.createObjectURL = (blob) => {
      files.push(blob as Blob);
      return "blob:report";
    };
    URL.revokeObjectURL = () => {};
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Loans & Income" }),
    );
    const sheet = await waitFor(() => {
      const found = document.querySelector(".report-sheet");
      expect(found).not.toBeNull();
      return found!;
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Download Loans & Income CSV" }),
    );

    const csv = await readText(files[0]);
    expect(csv).toContain("Loans & Income Report");
    for (const value of Object.values(SETTINGS)) {
      expect(sheet.textContent).not.toContain(value);
      expect(csv).not.toContain(value);
    }
  },
);
