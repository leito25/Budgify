import { useState, type ComponentProps } from "react";
import type { TranslationKey } from "../../shared/i18n";
import { LoanSummary } from "./LoanSummary";
import { LoansIncomeReport } from "./LoansIncomeReport";
import type { ReportSources } from "./use-report-data";

const REPORTS = [
  ["summary", "reports.loanSummary"],
  ["loansIncome", "reports.loansIncome.tab"],
] as const satisfies [string, TranslationKey][];

type ReportName = (typeof REPORTS)[number][0];

export function ReportsPage({
  sources,
  onExport,
  ...summary
}: ComponentProps<typeof LoanSummary> & {
  sources: ReportSources | null;
  onExport: ComponentProps<typeof LoansIncomeReport>["onExport"];
}) {
  const [shown, setShown] = useState<ReportName>("summary");
  const { state, workspace, t } = summary;
  return (
    <>
      <div
        className="report-switch no-print"
        role="group"
        aria-label={t("reports.switch")}
      >
        {REPORTS.map(([name, label]) => (
          <button
            key={name}
            type="button"
            className={`button ${shown === name ? "primary" : "secondary"}`}
            aria-pressed={shown === name}
            onClick={() => setShown(name)}
          >
            {t(label)}
          </button>
        ))}
      </div>
      {shown === "summary" ? (
        <LoanSummary {...summary} />
      ) : (
        <LoansIncomeReport
          state={state}
          workspace={workspace}
          sources={sources}
          t={t}
          onExport={onExport}
        />
      )}
    </>
  );
}
