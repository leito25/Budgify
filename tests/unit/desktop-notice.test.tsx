// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { DesktopDataNotice } from "../../shared/components/DesktopDataNotice";
import { translate, type Language } from "../../shared/i18n";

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
