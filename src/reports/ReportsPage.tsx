import { useState, type ComponentProps } from "react";
import type { TranslationKey } from "../../shared/i18n";
import { LoanSummary } from "./LoanSummary";
import { LoansIncomeReport } from "./LoansIncomeReport";
import type { BusinessReportSources } from "./use-business-report-data";

const REPORTS = [
  ["summary", "reports.loanSummary"],
  ["loansIncome", "reports.loansIncome.tab"],
] as const satisfies [string, TranslationKey][];

type ReportName = (typeof REPORTS)[number][0];

export function ReportsPage({
  business,
  onExport,
  ...summary
}: ComponentProps<typeof LoanSummary> & {
  business: BusinessReportSources | null;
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
          business={business}
          t={t}
          onExport={onExport}
        />
      )}
    </>
  );
}
