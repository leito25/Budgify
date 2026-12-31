import { todayDate } from "../../shared/domain/dates";
import {
  editorCurrency,
  formatEditorMoney,
} from "../../shared/domain/editor-currency";
import {
  buildLoansIncomeCsv,
  CASHFLOW_FIGURES,
  DEBT_FIGURES,
  type ReportContext,
} from "../../shared/domain/loans-income-csv";
import {
  buildLoansIncomeReport,
  type LoansIncomeReport as Report,
  type ReportLoan,
  type ReportSource,
} from "../../shared/domain/loans-income-report";
import { statusLabels } from "../../shared/domain/status";
import type { IncomeEntry, Workspace } from "../../shared/domain/types";
import {
  formatLocaleDate,
  formatPercent,
  type TranslationKey,
} from "../../shared/i18n";
import type { AppState } from "../../shared/storage/model";
import { printPage, saveCsv } from "../../shared/native/export";
import { useReportData, type ReportSources } from "./use-report-data";

type Translate = (key: TranslationKey) => string;

interface PageProps {
  state: AppState;
  workspace: Workspace;
  t: Translate;
  /** Runs a save or print, and shows the message if it fails. */
  onExport: (action: Promise<void>, failure: TranslationKey) => void;
}

export function LoansIncomeReport({
  sources,
  ...page
}: PageProps & { sources: ReportSources | null }) {
  return sources && <LoadedReport {...page} sources={sources} />;
}

function LoadedReport({
  sources,
  ...page
}: PageProps & { sources: ReportSources }) {
  const { state: loaded, retry } = useReportData(sources);
  const { t } = page;
  if (loaded.status === "ready")
    return (
      <ReportView
        {...page}
        source={loaded.data}
        companyName={loaded.companyName}
      />
    );
  return (
    <section className="page-section">
      <h1>{t("reports.title")}</h1>
      {loaded.status === "error" ? (
        <div className="error-banner" role="alert">
          <p>
            {t(
              page.workspace.mode === "personal"
                ? "personal.loadError"
                : "api.loadError",
            )}
          </p>
          <button type="button" className="button secondary" onClick={retry}>
            {t("api.retry")}
          </button>
        </div>
      ) : (
        <p className="storage-banner" role="status">
          {t(
            page.workspace.mode === "personal"
              ? "personal.loading"
              : "api.loading",
          )}
        </p>
      )}
    </section>
  );
}

function ReportView({
  state,
  workspace,
  source,
  companyName,
  t,
  onExport,
}: PageProps & { source: ReportSource; companyName: string }) {
  const conversion = editorCurrency(state, {
    ...workspace,
    baseCurrency: source.baseCurrency,
  });
  const context: ReportContext = {
    language: state.language,
    mode: workspace.mode,
    companyName,
    conversion,
    conversionUnavailable: conversion.currency !== workspace.displayCurrency,
  };
  const report = buildLoansIncomeReport(source, todayDate());
  return (
    <section className="page-section">
      <div className="page-heading no-print">
        <div>
          <p className="eyebrow">{conversion.currency}</p>
          <h1>{t("reports.title")}</h1>
        </div>
        <div className="report-actions">
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              onExport(
                saveCsv(
                  buildLoansIncomeCsv(report, context),
                  `budgify-${workspace.mode}-loans-income.csv`,
                ),
                "export.failed",
              )
            }
          >
            {t("reports.loansIncome.downloadCsv")}
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => onExport(printPage(), "print.failed")}
          >
            {t("reports.loansIncome.print")}
          </button>
        </div>
      </div>
      <ReportSheet report={report} context={context} t={t} />
    </section>
  );
}

interface SheetProps {
  report: Report;
  context: ReportContext;
  t: Translate;
}

/** A figure with its currency code, which the symbol alone does not name. */
function money(amountMinor: number, { conversion, language }: ReportContext) {
  const text = formatEditorMoney(amountMinor, conversion, language);
  return text.includes(conversion.currency)
    ? text
    : `${text} ${conversion.currency}`;
}

function ReportSheet(props: SheetProps) {
  const { report, context, t } = props;
  return (
    <article className="report-sheet">
      <header>
        {context.companyName && (
          <p className="report-company">{context.companyName}</p>
        )}
        <h2>{t("reports.loansIncome.title")}</h2>
        <p className="muted">
          <span className="figure">
            {formatLocaleDate(report.asOfDate, context.language)}
          </span>{" "}
          · {t(`workspace.${context.mode}`)} · {context.conversion.currency}
        </p>
        <p className="muted">{t("app.estimateNotice")}</p>
        {context.conversionUnavailable && (
          <p>{t("reports.loansIncome.conversionNote")}</p>
        )}
      </header>
      <Summary {...props} />
      <ActiveLoans {...props} />
      <PaidLoans {...props} />
      <Income
        {...props}
        title="reports.loansIncome.recurring"
        entries={report.recurringIncome}
      />
      <Income
        {...props}
        title="reports.loansIncome.oneTime"
        entries={report.oneTimeIncome}
      />
    </article>
  );
}

function Summary({ report, context, t }: SheetProps) {
  const figures = (list: typeof DEBT_FIGURES) =>
    list.map(([figure, label]) => (
      <div key={figure}>
        <dt>{t(label)}</dt>
        <dd className="figure">{money(report.summary[figure], context)}</dd>
      </div>
    ));
  return (
    <section>
      <h3>{t("reports.loansIncome.summary")}</h3>
      <dl className="report-figures">{figures(DEBT_FIGURES)}</dl>
      <dl className="report-figures">
        {figures(CASHFLOW_FIGURES)}
        <div>
          <dt>{t("reports.loansIncome.dti")}</dt>
          <dd className="figure">
            {report.summary.debtToIncomePercent === null
              ? "—"
              : formatPercent(
                  report.summary.debtToIncomePercent,
                  context.language,
                )}
          </dd>
        </div>
      </dl>
    </section>
  );
}

interface Column<Row> {
  label: string;
  value: (row: Row) => string;
  figure?: boolean;
}

function Section<Row extends { id: string }>({
  title,
  columns,
  rows,
  t,
}: {
  title: TranslationKey;
  columns: Column<Row>[];
  rows: Row[];
  t: Translate;
}) {
  return (
    <section>
      <h3>{t(title)}</h3>
      {rows.length === 0 ? (
        <p className="muted">{t("reports.loansIncome.empty")}</p>
      ) : (
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.label} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td
                    key={column.label}
                    data-label={column.label}
                    className={column.figure ? "figure" : undefined}
                  >
                    {column.value(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function loanColumns(t: Translate): Column<ReportLoan>[] {
  return [
    { label: t("loans.name"), value: (loan) => loan.name },
    { label: t("loans.description"), value: (loan) => loan.description },
  ];
}

function originalPrincipal({ context, t }: SheetProps): Column<ReportLoan> {
  return {
    label: t("reports.loansIncome.originalPrincipal"),
    value: (loan) => money(loan.principalMinor, context),
    figure: true,
  };
}

function ActiveLoans(props: SheetProps) {
  const { report, context, t } = props;
  return (
    <Section
      title="reports.loansIncome.activeLoans"
      rows={report.activeLoans}
      t={t}
      columns={[
        ...loanColumns(t),
        {
          label: t("common.status"),
          value: (loan) => t(statusLabels[loan.status]),
        },
        originalPrincipal(props),
        {
          label: t("reports.loansIncome.remainingPrincipal"),
          value: (loan) => money(loan.remainingPrincipalMinor, context),
          figure: true,
        },
        {
          label: t("reports.loansIncome.nextDue"),
          value: (loan) =>
            loan.nextDueDate
              ? formatLocaleDate(loan.nextDueDate, context.language)
              : "—",
          figure: true,
        },
      ]}
    />
  );
}

function PaidLoans(props: SheetProps) {
  return (
    <Section
      title="reports.loansIncome.paidLoans"
      rows={props.report.paidLoans}
      t={props.t}
      columns={[...loanColumns(props.t), originalPrincipal(props)]}
    />
  );
}

function Income({
  title,
  entries,
  context,
  t,
}: SheetProps & { title: TranslationKey; entries: IncomeEntry[] }) {
  return (
    <Section
      title={title}
      rows={entries}
      t={t}
      columns={[
        { label: t("income.source"), value: (entry) => entry.source },
        { label: t("income.description"), value: (entry) => entry.description },
        {
          label: t("income.date"),
          value: (entry) =>
            formatLocaleDate(entry.dateReceived, context.language),
          figure: true,
        },
        {
          label: t("income.amount"),
          value: (entry) => money(entry.amountMinor, context),
          figure: true,
        },
      ]}
    />
  );
}
