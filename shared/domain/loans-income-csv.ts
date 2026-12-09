import { translate, type Language, type TranslationKey } from "../i18n";
import { csvCell, csvTextCell } from "./csv";
import { editorAmount, type EditorCurrency } from "./editor-currency";
import type {
  LoansIncomeReport,
  ReportLoan,
  ReportSummary,
} from "./loans-income-report";
import { statusLabels } from "./status";
import type { IncomeEntry, WorkspaceMode } from "./types";

/** What the preview and the CSV say around the figures. */
export interface ReportContext {
  language: Language;
  mode: WorkspaceMode;
  /** Blank when there is none to show. */
  companyName: string;
  conversion: EditorCurrency;
  conversionUnavailable: boolean;
}

type MoneyFigure = Exclude<keyof ReportSummary, "debtToIncomePercent">;

export const DEBT_FIGURES: [MoneyFigure, TranslationKey][] = [
  ["totalActiveDebtMinor", "reports.loansIncome.totalDebt"],
  ["principalRemainingMinor", "reports.loansIncome.remainingPrincipal"],
  ["interestRemainingMinor", "reports.loansIncome.interest"],
  ["lateInterestMinor", "reports.loansIncome.lateInterest"],
];

export const CASHFLOW_FIGURES: [MoneyFigure, TranslationKey][] = [
  ["monthlyObligationsMinor", "reports.loansIncome.obligations"],
  ["recurringIncomeMinor", "dashboard.recurringIncome"],
  ["monthlyNetBalanceMinor", "reports.loansIncome.monthlyNet"],
  ["oneTimeIncomeMinor", "reports.loansIncome.oneTime"],
];

export function formatDebtToIncome(percent: number | null): string {
  return percent === null ? "—" : `${percent.toFixed(1)}%`;
}

type Row = string[];

function writer({ language, conversion }: ReportContext) {
  const t = (key: TranslationKey) => translate(language, key);
  return {
    t,
    label: (key: TranslationKey) => csvCell(t(key)),
    money: (key: TranslationKey) =>
      csvCell(`${t(key)} (${conversion.currency})`),
    amount: (minor: number) => csvCell(editorAmount(minor, conversion)),
  };
}

type Writer = ReturnType<typeof writer>;

function headerRows(
  report: LoansIncomeReport,
  context: ReportContext,
  { t, label }: Writer,
): Row[] {
  const rows: Row[] = [
    [label("reports.loansIncome.title")],
    [label("reports.loansIncome.date"), csvCell(report.asOfDate)],
    [
      label("reports.loansIncome.workspace"),
      csvCell(t(`workspace.${context.mode}`)),
    ],
  ];
  if (context.companyName)
    rows.push([
      label("reports.loansIncome.company"),
      csvTextCell(context.companyName),
    ]);
  rows.push(
    [label("common.currency"), csvCell(context.conversion.currency)],
    [label("app.estimateNotice")],
  );
  if (context.conversionUnavailable)
    rows.push([label("reports.loansIncome.conversionNote")]);
  return rows;
}

function summaryRows(
  { summary }: LoansIncomeReport,
  { label, money, amount }: Writer,
): Row[] {
  return [
    [label("reports.loansIncome.summary")],
    ...[...DEBT_FIGURES, ...CASHFLOW_FIGURES].map(([figure, key]) => [
      money(key),
      amount(summary[figure]),
    ]),
    [
      label("reports.loansIncome.dti"),
      csvCell(formatDebtToIncome(summary.debtToIncomePercent)),
    ],
  ];
}

function sectionRows(
  title: TranslationKey,
  headings: string[],
  rows: Row[],
  { label }: Writer,
): Row[] {
  return [
    [label(title)],
    headings,
    ...(rows.length > 0 ? rows : [[label("reports.loansIncome.empty")]]),
  ];
}

function activeLoanRows(loans: ReportLoan[], out: Writer): Row[] {
  return sectionRows(
    "reports.loansIncome.activeLoans",
    [
      out.label("loans.name"),
      out.label("loans.description"),
      out.label("common.status"),
      out.money("reports.loansIncome.originalPrincipal"),
      out.money("reports.loansIncome.remainingPrincipal"),
      out.label("reports.loansIncome.nextDue"),
    ],
    loans.map((loan) => [
      csvTextCell(loan.name),
      csvTextCell(loan.description),
      csvCell(out.t(statusLabels[loan.status])),
      out.amount(loan.principalMinor),
      out.amount(loan.remainingPrincipalMinor),
      csvCell(loan.nextDueDate ?? ""),
    ]),
    out,
  );
}

function paidLoanRows(loans: ReportLoan[], out: Writer): Row[] {
  return sectionRows(
    "reports.loansIncome.paidLoans",
    [
      out.label("loans.name"),
      out.label("loans.description"),
      out.money("reports.loansIncome.originalPrincipal"),
    ],
    loans.map((loan) => [
      csvTextCell(loan.name),
      csvTextCell(loan.description),
      out.amount(loan.principalMinor),
    ]),
    out,
  );
}

function incomeRows(
  title: TranslationKey,
  entries: IncomeEntry[],
  out: Writer,
): Row[] {
  return sectionRows(
    title,
    [
      out.label("income.source"),
      out.label("income.description"),
      out.label("income.date"),
      out.money("income.amount"),
    ],
    entries.map((entry) => [
      csvTextCell(entry.source),
      csvTextCell(entry.description),
      csvCell(entry.dateReceived),
      out.amount(entry.amountMinor),
    ]),
    out,
  );
}

export function buildLoansIncomeCsv(
  report: LoansIncomeReport,
  context: ReportContext,
): string {
  const out = writer(context);
  const blocks = [
    headerRows(report, context, out),
    summaryRows(report, out),
    activeLoanRows(report.activeLoans, out),
    paidLoanRows(report.paidLoans, out),
    incomeRows("reports.loansIncome.recurring", report.recurringIncome, out),
    incomeRows("reports.loansIncome.oneTime", report.oneTimeIncome, out),
  ];
  return blocks
    .map((rows) => rows.map((row) => row.join(",")).join("\r\n"))
    .join("\r\n\r\n");
}
