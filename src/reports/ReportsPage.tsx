import {
  editorCurrency,
  formatDisplayMoney,
} from "../../shared/domain/editor-currency";
import { todayDate } from "../../shared/domain/dates";
import { aggregateWorkspace } from "../../shared/domain/aggregates";
import { statusLabels } from "../../shared/domain/status";
import {
  formatLocaleDate,
  localeFor,
  type TranslationKey,
} from "../../shared/i18n";
import type { AppState } from "../../shared/storage/model";
import type { Workspace } from "../../shared/domain/types";
import { Metric } from "../../shared/components/Metric";

export function ReportsPage({
  state,
  workspace,
  aggregate,
  onCsv,
  onPrint,
  t,
}: {
  state: AppState;
  workspace: Workspace;
  aggregate: ReturnType<typeof aggregateWorkspace>;
  onCsv: () => void;
  onPrint: () => void;
  t: (key: TranslationKey) => string;
}) {
  const shownCurrency = editorCurrency(state, workspace).currency;
  const locale = localeFor(state.language, workspace.displayCurrency);
  const nextFive = aggregate.calendarEntries
    .filter((entry) => entry.status !== "Paid")
    .slice(0, 5);
  return (
    <section className="page-section">
      <div className="page-heading no-print">
        <div>
          <p className="eyebrow">{shownCurrency}</p>
          <h1>{t("reports.title")}</h1>
        </div>
        <div className="report-actions">
          <button type="button" className="button secondary" onClick={onCsv}>
            {t("reports.downloadCsv")}
          </button>
          <button type="button" className="button primary" onClick={onPrint}>
            {t("reports.print")}
          </button>
        </div>
      </div>
      <article className="print-summary">
        <div className="print-header">
          <div className="brand-mark">b.</div>
          <div>
            <p className="eyebrow">
              {t("app.name")} · {shownCurrency}
            </p>
            <h1>{t("reports.title")}</h1>
            <p>
              {formatLocaleDate(todayDate(), state.language)} ·{" "}
              {t("app.estimateNotice")}
            </p>
          </div>
        </div>
        <div className="metric-grid three">
          <Metric
            label={t("dashboard.principal")}
            value={formatDisplayMoney(
              aggregate.principalRemainingMinor,
              state,
              workspace,
              locale,
            )}
          />
          <Metric
            label={t("dashboard.totalInterest")}
            value={formatDisplayMoney(
              aggregate.interestRemainingMinor,
              state,
              workspace,
              locale,
            )}
          />
          <Metric
            label={t("dashboard.monthlyPayments")}
            value={formatDisplayMoney(
              aggregate.monthlyObligationsMinor,
              state,
              workspace,
              locale,
            )}
          />
        </div>
        <h2>{t("reports.nextPayments")}</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th>{t("loans.name")}</th>
              <th>{t("common.dueDate")}</th>
              <th>{t("common.amount")}</th>
              <th>{t("common.status")}</th>
            </tr>
          </thead>
          <tbody>
            {nextFive.map((entry) => (
              <tr key={`${entry.loanId}-${entry.installment.index}`}>
                <td>{entry.loanName}</td>
                <td>
                  {formatLocaleDate(entry.installment.dueDate, state.language)}
                </td>
                <td>
                  {formatDisplayMoney(
                    entry.installment.amountMinor,
                    state,
                    workspace,
                    locale,
                  )}
                </td>
                <td>{t(statusLabels[entry.status])}</td>
              </tr>
            ))}
            {nextFive.length === 0 && (
              <tr>
                <td colSpan={4}>{t("common.empty")}</td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="small muted">{t("reports.fullSchedule")}</p>
      </article>
      <p className="no-print muted">{t("reports.fullSchedule")}</p>
    </section>
  );
}
