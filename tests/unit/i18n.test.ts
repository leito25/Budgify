import { describe, expect, it } from "vitest";
import { en } from "../../shared/i18n/en";
import { es } from "../../shared/i18n/es";
import { formatLocaleDate, formatPercent, translate } from "../../shared/i18n";
import { masteryKey } from "../../shared/i18n/mastery";

describe("translations", () => {
  it("keeps English and Spanish keys in sync", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it("has a question, four options and an explanation for all 10 challenges in both languages", () => {
    const parts = ["question", "a", "b", "c", "d", "explanation"] as const;
    for (const language of ["en", "es"] as const) {
      for (let number = 1; number <= 10; number += 1) {
        for (const part of parts) {
          const text = translate(language, masteryKey(number, part));
          expect(text.length).toBeGreaterThan(1);
        }
      }
    }
  });

  it("labels the levels in both languages", () => {
    const keys = [
      "quest.mastery.levelLabel",
      "quest.mastery.widgetLevel",
      "quest.mastery.levelComplete",
      "quest.mastery.levelCurrent",
      "quest.mastery.levelLocked",
    ] as const;
    for (const key of keys) {
      expect(translate("en", key)).toMatch(/^Level \{/);
      expect(translate("es", key)).toMatch(/^Nivel \{/);
    }
  });

  it("uses no exclamation marks in the Money Mastery text", () => {
    const text = [...Object.entries(en), ...Object.entries(es)]
      .filter(([key]) => key.startsWith("quest.mastery"))
      .map(([, value]) => value);
    expect(text.filter((value) => value.includes("!"))).toEqual([]);
  });

  it("returns translated labels and formats dates for the selected locale", () => {
    expect(translate("en", "nav.dashboard")).toBe("Dashboard");
    expect(translate("es", "nav.dashboard")).toBe("Panel");
    expect(formatLocaleDate("2026-11-23", "es")).toContain("2026");
    expect(formatLocaleDate("2026-11-23", "en")).toContain("2026");
  });
});

describe("where Personal records are", () => {
  it("never says they stay only on the device", () => {
    const claims =
      /(stays? in this browser|stays? on this (phone|computer)|not synced|do not appear|se quedan? en este (navegador|teléfono|computador)\.|no se sincronizan|no aparecen)/i;
    const offenders = [...Object.values(en), ...Object.values(es)].filter(
      (value) => claims.test(value),
    );
    expect(offenders).toEqual([]);
  });
});

describe("formatPercent", () => {
  it("shows one decimal with the language's decimal mark", () => {
    expect(formatPercent(19.64, "en")).toBe("19.6%");
    expect(formatPercent(2, "es")).toBe("2,0%");
  });
});
