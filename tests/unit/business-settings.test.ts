import { describe, expect, it } from "vitest";
import cases from "../fixtures/business-settings-cases.json";
import {
  BLANK_SETTINGS,
  draftFromSettings,
  numberFromText,
  settingsForSave,
  settingsFromDraft,
  validateBusinessSettings,
} from "../../shared/domain/business-settings";

interface Case {
  name: string;
  set?: Record<string, unknown>;
  remove?: string[];
  invalidField: string | null;
}

function build(testCase: Case): Record<string, unknown> {
  const input: Record<string, unknown> = { ...cases.base, ...testCase.set };
  for (const key of testCase.remove ?? []) delete input[key];
  for (const [key, value] of Object.entries(input)) {
    const match = typeof value === "string" && /^\{x(\d+)\}$/.exec(value);
    if (match) input[key] = "x".repeat(Number(match[1]));
  }
  return input;
}

describe("business settings rules", () => {
  it.each(cases.cases as Case[])(
    "gives the same answer as the API: $name",
    (testCase) => {
      const fields = validateBusinessSettings(build(testCase)).map(
        (issue) => issue.field,
      );
      expect(fields).toEqual(
        testCase.invalidField === null ? [] : [testCase.invalidField],
      );
    },
  );

  it("starts from blank company details and safe defaults", () => {
    expect(BLANK_SETTINGS).toMatchObject({
      companyName: "",
      taxRate: 0,
      paymentTerms: 30,
      quotePrefix: "QUO-",
      invoicePrefix: "INV-",
    });
  });
});

describe("typed text", () => {
  it("becomes numbers, with blank as missing and other text as NaN", () => {
    expect(numberFromText("7.5")).toBe(7.5);
    expect(numberFromText("")).toBeUndefined();
    expect(numberFromText("  ")).toBeUndefined();
    expect(numberFromText("abc")).toBeNaN();
  });

  it("is checked as numbers, so blank and text are refused", () => {
    const draft = draftFromSettings({ ...BLANK_SETTINGS, companyName: "Co" });
    const fieldsFor = (taxRate: string) =>
      validateBusinessSettings(settingsFromDraft({ ...draft, taxRate })).map(
        (issue) => issue.field,
      );
    expect(fieldsFor("7.5")).toEqual([]);
    expect(fieldsFor("")).toEqual(["taxRate"]);
    expect(fieldsFor("abc")).toEqual(["taxRate"]);
  });

  it("is trimmed on save, except prefixes, which stay as typed", () => {
    const draft = {
      ...draftFromSettings(BLANK_SETTINGS),
      companyName: "  Co  ",
      address: " 1 Road\nSuite 2 ",
      taxRate: "7.5",
      paymentTerms: "45",
      quotePrefix: "Quo-",
    };
    expect(settingsForSave(draft)).toMatchObject({
      companyName: "Co",
      address: "1 Road\nSuite 2",
      taxRate: 7.5,
      paymentTerms: 45,
      quotePrefix: "Quo-",
    });
  });
});
