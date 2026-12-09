import { describe, expect, it } from "vitest";
import {
  buildLoansIncomeCsv,
  type ReportContext,
} from "../../shared/domain/loans-income-csv";
import { buildLoansIncomeReport } from "../../shared/domain/loans-income-report";
import { REPORT_DATE, reportSource } from "../fixtures/report-workspace";

function csv(
  overrides: Partial<ReportContext> = {},
  source = reportSource(),
): string {
  return buildLoansIncomeCsv(buildLoansIncomeReport(source, REPORT_DATE), {
    language: "en",
    mode: "personal",
    companyName: "",
    conversion: { base: "USD", currency: "USD", rate: 1 },
    conversionUnavailable: false,
    ...overrides,
  });
}

describe("loans and income CSV", () => {
  it("holds the header, summary and four sections", () => {
    const text = csv();
    for (const line of [
      '"Loans & Income Report"',
      '"Date","2026-11-23"',
      '"Workspace","Personal"',
      '"Currency","USD"',
      '"Summary"',
      '"Active Loans"',
      '"Paid-off Loans"',
      '"Recurring Income"',
      '"One-time Income"',
      '"Monthly obligations (USD)","618.00"',
      '"Debt-to-income","30.9%"',
      '"Late","","Overdue","900.00","600.00","2026-11-01"',
      '"Done","","900.00"',
      '"Salary","","2026-11-23","2000.00"',
    ])
      expect(text.split("\r\n")).toContain(line);
    expect(text).not.toContain("Company name");
    expect(text).not.toContain("Exchange rate unavailable");
  });

  it("uses Spanish headings", () => {
    const text = csv({ language: "es" });
    expect(text).toContain('"Préstamos activos"');
    expect(text).toContain('"Capital pendiente (USD)"');
    expect(text).toContain('"Resumen"');
  });

  it("shows an em dash without recurring income, and empty sections", () => {
    const text = csv(
      {},
      { baseCurrency: "USD", loans: [], payments: [], income: [] },
    );
    expect(text).toContain('"Debt-to-income","—"');
    expect(text.match(/"Nothing to show\."/g)).toHaveLength(4);
  });

  it("converts to the display currency without changing the input", () => {
    const source = reportSource();
    const original = structuredClone(source);
    const text = csv(
      { conversion: { base: "USD", currency: "COP", rate: 4000 } },
      source,
    );
    expect(text).toContain('"Monthly obligations (COP)","2472000"');
    expect(text).toContain('"Amount (COP)"');
    expect(source).toEqual(original);
  });

  it("says when conversion is unavailable", () => {
    const text = csv({ conversionUnavailable: true });
    expect(text).toContain('"Exchange rate unavailable — showing base');
    expect(text).toContain('"Currency","USD"');
  });

  it("keeps punctuation, line breaks and markup as text", () => {
    const source = reportSource();
    source.loans[0].name = 'Café, "Ñandú"';
    source.loans[0].description = "one\ntwo <b>bold</b>";
    const text = csv({}, source);
    expect(text).toContain('"Café, ""Ñandú""","one\ntwo <b>bold</b>"');
  });

  it.each(["=", "+", "-", "@", "\t", "\r"])(
    "neutralizes typed text starting with %j",
    (start) => {
      const source = reportSource();
      source.loans[0].name = `${start}loan`;
      source.loans[0].description = `${start}about`;
      source.income[0].source = `${start}source`;
      source.income[1].description = `${start}note`;
      const text = csv(
        { mode: "business", companyName: `${start}company` },
        source,
      );
      for (const word of ["loan", "about", "source", "note", "company"])
        expect(text).toContain(`"'${start}${word}"`);
    },
  );

  it("leaves negative amounts as numbers", () => {
    const source = reportSource();
    source.income = [];
    expect(csv({}, source)).toContain('"Monthly net balance (USD)","-618.00"');
  });
});
