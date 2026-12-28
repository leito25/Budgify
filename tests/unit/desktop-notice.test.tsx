// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { DesktopDataNotice } from "../../shared/components/DesktopDataNotice";
import { translate, type Language } from "../../shared/i18n";
import { WorkspaceSetup } from "../../src/auth/WorkspaceSetup";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function noticeFrom(protocol: string, language: Language): string | null {
  vi.stubGlobal("location", { protocol });
  const { container } = render(
    <DesktopDataNotice t={(key) => translate(language, key)} />,
  );
  return container.textContent || null;
}

describe("separate-data notice", () => {
  it.each([
    ["en", "Personal records entered on the web do not appear in this app."],
    [
      "es",
      "Los registros personales ingresados en la web no aparecen en esta aplicación.",
    ],
  ] as const)("is shown in the desktop app (%s)", (language, text) => {
    expect(noticeFrom("app:", language)).toBe(text);
  });

  it.each(["http:", "https:"])("is absent from the web (%s)", (protocol) => {
    expect(noticeFrom(protocol, "en")).toBeNull();
  });
});

describe("workspace screen privacy note", () => {
  function setupText(protocol: string): string {
    vi.stubGlobal("location", { protocol });
    const { container } = render(
      <WorkspaceSetup
        start={{ workspace: "personal", currency: "USD", language: "en" }}
        startingRegion="US"
        firstSetup={false}
        rememberedCurrency={() => null}
        language="en"
        onLanguage={vi.fn()}
        onContinue={vi.fn()}
        saving={false}
        storageMode="indexeddb"
        t={(key) => translate("en", key)}
        error=""
      />,
    );
    return container.textContent ?? "";
  }

  it("speaks of this computer in the desktop app", () => {
    const text = setupText("app:");
    expect(text).toContain("stays on this computer");
    expect(text).not.toContain("browser");
  });

  it("speaks of this browser on the web", () => {
    expect(setupText("https:")).toContain("stays in this browser");
  });
});
