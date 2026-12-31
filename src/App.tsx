import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ApiClient } from "../shared/api/client";
import { BusinessStore } from "../shared/api/business-store";
import { BusinessSettingsStore } from "../shared/api/business-settings-store";
import { ProfileStore } from "../shared/api/profile-store";
import { PreferencesStore } from "../shared/api/preferences-store";
import { usePreferences } from "../shared/api/use-preferences";
import {
  rememberedCurrency,
  sentChoices,
  startingPreferences,
  type PreferenceChanges,
  type Preferences,
} from "../shared/domain/preferences";
import { rememberPreferences } from "../shared/storage/preferences-memory";
import { useProfile, useProfileHistory } from "../shared/api/use-profile";

import { ChallengeStore } from "../shared/api/challenge-store";
import { useChallengeProgress } from "../shared/api/use-challenge-progress";
import {
  useBusinessData,
  withBusinessData,
} from "../shared/api/use-business-data";
import { loadConfig } from "../shared/auth/config";
import { DesktopDataNotice } from "../shared/components/DesktopDataNotice";
import { NameNotice } from "../shared/components/NameNotice";
import { UserMenu } from "../shared/components/UserMenu";
import { useResolvedTheme } from "../shared/theme/theme";
import { SearchBox } from "../shared/search/SearchBox";
import { searchLocal, type SearchResult } from "../shared/search/local-search";
import { searchRemote } from "../shared/search/remote-search";
import { StorageBanner } from "../shared/components/StorageBanner";
import { SignInScreen } from "./auth/SignInScreen";
import { WorkspaceSetup } from "./auth/WorkspaceSetup";
import {
  PreferencesLoadError,
  PreferencesLoading,
} from "./auth/PreferencesGate";
import { WorkspacePreferencesSection } from "./settings/WorkspacePreferencesSection";
import { SettingsPage } from "./settings/SettingsPage";
import { BusinessSettingsPage } from "./business-settings/BusinessSettingsPage";

import { ChallengePanel } from "./quest/ChallengePanel";
import { ScoreWidget } from "./quest/ScoreWidget";
import { ReportsPage } from "./reports/ReportsPage";
import { SessionManager } from "../shared/auth/session";
import { apiOptionsFor } from "../shared/auth/session-api";
import { WorkspaceIndicator } from "../shared/components/WorkspaceIndicator";
import type { Session } from "../shared/auth/supabase-auth";
import { AuditNote, personLabel } from "../shared/components/AuditNote";
import { DataTable, type DataColumn } from "../shared/components/DataTable";
import {
  editorAmount,
  editorCurrency,
  exchangeRateFor,
  formatDisplayMoney,
  formatEditorMoney,
  minorUnitsFromEditorInput,
} from "../shared/domain/editor-currency";
import {
  inWorkspace,
  removeById,
  updateActiveWorkspace,
  upsertById,
  withChoices,
} from "../shared/domain/workspace-updates";
import { errorText } from "../shared/errors";
import { useLiveExchangeRate } from "../shared/hooks/use-live-exchange-rate";
import { clearExports, printPage, saveCsv } from "../shared/native/export";
import { PhoneDataNotice } from "../shared/components/PhoneDataNotice";
import { useSystemBars } from "../shared/native/system-bars";
import { platformKey } from "../shared/native/wording";
import { PaymentRemindersSection } from "./settings/PaymentRemindersSection";
import { ThisPhoneSection } from "./settings/ThisPhoneSection";
import { useAppReminders } from "../shared/reminders/use-app-reminders";
import { useBackButton } from "../shared/native/use-back-button";
import { makeId } from "../shared/ids";
import { Dialog } from "../shared/ui/Dialog";
import { Field } from "../shared/ui/Field";
import { statusBadge } from "../shared/ui/status-badge";
import { validationMessage } from "../shared/ui/validation-message";
import { aggregateWorkspace } from "../shared/domain/aggregates";
import { canCreateActiveLoan } from "../shared/domain/business-limit";
import { settleInstallment } from "../shared/domain/late-interest";
import { todayDate } from "../shared/domain/dates";
import { deriveLoanStatus, statusLabels } from "../shared/domain/status";
import { Metric } from "../shared/components/Metric";
import { decimalPlaces } from "../shared/domain/money";
import { buildAmortizationCsv } from "../shared/domain/reports";
import { rateToMonthly } from "../shared/domain/rates";
import { generateSchedule } from "../shared/domain/schedule";
import type {
  Audit,
  Currency,
  IncomeEntry,
  Loan,
  LoanStatus,
  Payment,
  Region,
  Workspace,
  WorkspaceMode,
} from "../shared/domain/types";
import { referenceRates } from "../shared/data/reference-rates";
import {
  formatLocaleDate,
  formatPercent,
  localeFor,
  translate,
  type Language,
  type TranslationKey,
} from "../shared/i18n";
import type { ValidationIssue } from "../shared/domain/validation";
import { validateIncome, validateLoan } from "../shared/domain/validation";
import { createInitialState, resetState } from "../shared/storage/seed";
import type { AppState, Theme } from "../shared/storage/model";
import {
  createBrowserRepository,
  RecoveryRequiredError,
  StorageRepository,
  type StorageMode,
} from "../shared/storage/repository";

type ViewName =
  | "dashboard"
  | "loans"
  | "income"
  | "calendar"
  | "quest"
  | "reports"
  | "settings"
  | "business-settings";
type LoanDraftFields = {
  name: string;
  description: string;
  principal: string;
  termMonths: string;
  ratePercent: string;
  rateBasis: Loan["rateBasis"];
  interestType: Loan["interestType"];
  penaltyRatePercent: string;
  firstDueDate: string;
};
type IncomeDraftFields = {
  source: string;
  description: string;
  amount: string;
  dateReceived: string;
  frequency: IncomeEntry["frequency"];
};

const navigation: { view: ViewName; label: TranslationKey; icon: string }[] = [
  { view: "dashboard", label: "nav.dashboard", icon: "◫" },
  { view: "loans", label: "nav.loans", icon: "▤" },
  { view: "income", label: "nav.income", icon: "◌" },
  { view: "calendar", label: "nav.calendar", icon: "▦" },
  { view: "quest", label: "nav.quest", icon: "✧" },
];

/** Header labels of the pages that are not in the main navigation list. */
const otherPageLabels: Partial<Record<ViewName, TranslationKey>> = {
  reports: "reports.title",
  settings: "settings.title",
  "business-settings": "menu.businessSettings",
};

function pageLabel(view: ViewName): TranslationKey {
  const listed = navigation.find((item) => item.view === view);
  return otherPageLabels[view] ?? listed?.label ?? "nav.dashboard";
}

/** The hash is a page name, optionally followed by a record to highlight: `#loans/<id>`. */
function parseHash(): { view: ViewName; highlight?: string } {
  const [route, ...rest] = window.location.hash.slice(1).split("/");
  const known =
    navigation.some((item) => item.view === route) ||
    route === "reports" ||
    route === "settings" ||
    route === "business-settings";
  return {
    view: known ? (route as ViewName) : "dashboard",
    highlight: known && rest.length > 0 ? rest.join("/") : undefined,
  };
}

function writeHash(view: ViewName): void {
  window.location.hash = view;
}

function scrollToTop(): void {
  document.documentElement.scrollTop = 0;
}

function getViewFromHash(): ViewName {
  return parseHash().view;
}

/** Small Business records show who added them, and who changed them if someone else did. */
function auditColumns<Row>(
  workspace: Workspace,
  record: (row: Row) => Audit,
  t: (key: TranslationKey) => string,
): DataColumn<Row>[] {
  if (workspace.mode !== "business") return [];
  return [
    {
      key: "addedBy",
      label: t("audit.addedBy"),
      value: (row) => {
        const person = record(row).addedBy;
        return person ? personLabel(person) : "";
      },
      render: (row) => <AuditNote record={record(row)} t={t} />,
    },
  ];
}

function LedgerPage({
  state,
  workspace,
  view,
  highlightKey,
  onAddLoan,
  onEditLoan,
  onDeleteLoan,
  onAddIncome,
  onEditIncome,
  onDeleteIncome,
  t,
}: {
  state: AppState;
  workspace: Workspace;
  view: "loans" | "income";
  highlightKey?: string;
  onAddLoan: () => void;
  onEditLoan: (loan: Loan) => void;
  onDeleteLoan: (loan: Loan) => void;
  onAddIncome: () => void;
  onEditIncome: (entry: IncomeEntry) => void;
  onDeleteIncome: (entry: IncomeEntry) => void;
  t: (key: TranslationKey) => string;
}) {
  const shownCurrency = editorCurrency(state, workspace).currency;
  const locale = localeFor(state.language, workspace.displayCurrency);
  const aggregate = aggregateWorkspace(
    workspace.loans,
    workspace.payments,
    workspace.income,
    workspace.baseCurrency,
    todayDate(),
  );

  if (view === "loans") {
    const rows = workspace.loans.map((loan) => {
      const schedule = generateSchedule(loan, workspace.baseCurrency);
      const payments = workspace.payments.filter(
        (payment) => payment.loanId === loan.id,
      );
      const status = deriveLoanStatus(schedule, payments, todayDate());
      const paid = new Set(payments.map((payment) => payment.installmentIndex));
      return {
        loan,
        status,
        remaining: schedule.reduce(
          (sum, item) => sum + (paid.has(item.index) ? 0 : item.principalMinor),
          0,
        ),
        next: schedule.find((item) => !paid.has(item.index)),
        payment: schedule[0]?.amountMinor ?? 0,
      };
    });
    const columns: DataColumn<(typeof rows)[number]>[] = [
      { key: "name", label: t("loans.name"), value: (row) => row.loan.name },
      {
        key: "status",
        label: t("common.status"),
        value: (row) => row.status,
        render: (row) => statusBadge(row.status, t(statusLabels[row.status])),
      },
      {
        key: "principal",
        label: t("loans.principal"),
        value: (row) => row.remaining,
        render: (row) =>
          formatDisplayMoney(row.remaining, state, workspace, locale),
      },
      {
        key: "payment",
        label: t("loans.payment"),
        value: (row) => row.payment,
        render: (row) =>
          formatDisplayMoney(row.payment, state, workspace, locale),
      },
      {
        key: "next",
        label: t("common.dueDate"),
        value: (row) => row.next?.dueDate ?? "",
        render: (row) =>
          row.next
            ? formatLocaleDate(row.next.dueDate, state.language)
            : t("calendar.paid"),
      },
      ...auditColumns<(typeof rows)[number]>(workspace, (row) => row.loan, t),
    ];

    return (
      <section className="page-section">
        <div className="page-heading">
          <div>
            <p className="eyebrow">
              {shownCurrency} · {t("app.estimateNotice")}
            </p>
            <h1>{t("loans.title")}</h1>
          </div>
          <button type="button" className="button primary" onClick={onAddLoan}>
            {t("loans.add")}
          </button>
        </div>
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={(row) => row.loan.id}
          highlightKey={highlightKey}
          searchLabel={t("loans.search")}
          actionsLabel={t("common.actions")}
          recordsLabel={t("common.records")}
          searchText={(row) =>
            `${row.loan.name} ${row.loan.description} ${row.status}`
          }
          emptyText={t("common.empty")}
          actions={(row) => (
            <>
              <button
                type="button"
                className="text-button"
                onClick={() => onEditLoan(row.loan)}
              >
                {t("common.edit")}
              </button>
              <button
                type="button"
                className="text-button danger-text"
                onClick={() => onDeleteLoan(row.loan)}
              >
                {t("common.delete")}
              </button>
            </>
          )}
        />
      </section>
    );
  }

  const rows = workspace.income.map((entry) => ({
    entry,
    frequency:
      entry.frequency === "recurring"
        ? t("income.recurring")
        : t("income.oneTime"),
  }));
  const columns: DataColumn<(typeof rows)[number]>[] = [
    {
      key: "source",
      label: t("income.source"),
      value: (row) => row.entry.source,
    },
    {
      key: "frequency",
      label: t("income.frequency"),
      value: (row) => row.frequency,
    },
    {
      key: "amount",
      label: t("income.amount"),
      value: (row) => row.entry.amountMinor,
      render: (row) =>
        formatDisplayMoney(row.entry.amountMinor, state, workspace, locale),
    },
    {
      key: "date",
      label: t("income.date"),
      value: (row) => row.entry.dateReceived,
      render: (row) => formatLocaleDate(row.entry.dateReceived, state.language),
    },
    ...auditColumns<(typeof rows)[number]>(workspace, (row) => row.entry, t),
  ];

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{shownCurrency}</p>
          <h1>{t("income.title")}</h1>
        </div>
        <button type="button" className="button primary" onClick={onAddIncome}>
          {t("income.add")}
        </button>
      </div>
      <div className="metric-grid three">
        <Metric
          label={t("income.monthlyIncome")}
          value={formatDisplayMoney(
            aggregate.recurringIncomeMinor,
            state,
            workspace,
            locale,
          )}
        />
        <Metric
          label={t("income.oneTimeSnapshot")}
          value={formatDisplayMoney(
            aggregate.oneTimeIncomeMinor,
            state,
            workspace,
            locale,
          )}
        />
        <Metric
          label={t("income.debtToIncome")}
          value={
            aggregate.debtToIncomePercent === null
              ? t("dashboard.noIncome")
              : formatPercent(aggregate.debtToIncomePercent, state.language)
          }
        />
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(row) => row.entry.id}
        highlightKey={highlightKey}
        searchLabel={t("common.search")}
        actionsLabel={t("common.actions")}
        recordsLabel={t("common.records")}
        searchText={(row) =>
          `${row.entry.source} ${row.entry.description} ${row.frequency}`
        }
        emptyText={t("common.empty")}
        actions={(row) => (
          <>
            <button
              type="button"
              className="text-button"
              onClick={() => onEditIncome(row.entry)}
            >
              {t("common.edit")}
            </button>
            <button
              type="button"
              className="text-button danger-text"
              onClick={() => onDeleteIncome(row.entry)}
            >
              {t("common.delete")}
            </button>
          </>
        )}
      />
    </section>
  );
}

function Dashboard({
  state,
  workspace,
  userName,
  t,
  go,
  mastery,
}: {
  state: AppState;
  workspace: Workspace;
  userName: string | null;
  t: (key: TranslationKey) => string;
  go: (view: ViewName) => void;
  mastery: ReactNode;
}) {
  const shownCurrency = editorCurrency(state, workspace).currency;
  const locale = localeFor(state.language, workspace.displayCurrency);
  const aggregate = aggregateWorkspace(
    workspace.loans,
    workspace.payments,
    workspace.income,
    workspace.baseCurrency,
    todayDate(),
  );
  const activeDebtMinor =
    aggregate.principalRemainingMinor + aggregate.interestRemainingMinor;
  const principalShare =
    activeDebtMinor === 0
      ? 0
      : aggregate.principalRemainingMinor / activeDebtMinor;
  const unpaidPayments = aggregate.calendarEntries.filter(
    (entry) => entry.status !== "Paid",
  );
  const nextPayments = unpaidPayments.slice(0, 6);
  const money = (amount: number) => {
    const formatted = formatDisplayMoney(amount, state, workspace, locale);
    return formatted.includes(shownCurrency)
      ? formatted
      : `${formatted} ${shownCurrency}`;
  };
  const highestRateLoan = [...workspace.loans].sort(
    (left, right) =>
      rateToMonthly(right.rate, right.rateBasis) -
      rateToMonthly(left.rate, left.rateBasis),
  )[0];
  const statusGroups: {
    status: LoanStatus[];
    label: string;
    className: string;
  }[] = [
    {
      status: ["Active", "In grace"],
      label: t("calendar.active"),
      className: "lane-active",
    },
    {
      status: ["Overdue"],
      label: t("calendar.overdueStatus"),
      className: "lane-overdue",
    },
    { status: ["Paid"], label: t("calendar.paid"), className: "lane-paid" },
  ];

  function remainingForLoan(loan: Loan): number {
    const paid = new Set(
      workspace.payments
        .filter((payment) => payment.loanId === loan.id)
        .map((payment) => payment.installmentIndex),
    );
    return generateSchedule(loan, workspace.baseCurrency).reduce(
      (sum, installment) =>
        sum + (paid.has(installment.index) ? 0 : installment.principalMinor),
      0,
    );
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {formatLocaleDate(todayDate(), state.language)} · {shownCurrency}
          </p>
          <h1>{t("dashboard.title")}</h1>
          <p className="muted">
            {" "}
            {userName ? `${userName}, ` : ""}
            {t("app.estimateNotice")}
          </p>
        </div>
        <button
          type="button"
          className="button primary"
          onClick={() => go("loans")}
        >
          {t("loans.title")} ↓
        </button>
      </div>
      <div className="dashboard-grid">
        <article className="hero-card">
          <p className="eyebrow">{t("dashboard.netBalance")}</p>
          <strong className="hero-value">
            {money(aggregate.monthlyNetBalanceMinor)}
          </strong>
          <p className="small muted">{t("dashboard.balanceDescription")}</p>
          <div className="hero-details">
            <span>
              {t("dashboard.recurringIncome")}
              <strong>{money(aggregate.recurringIncomeMinor)}</strong>
            </span>
            <span>
              {t("dashboard.monthlyPayments")}
              <strong>{money(aggregate.monthlyObligationsMinor)}</strong>
            </span>
          </div>
        </article>
        <article className="panel-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">{t("dashboard.debtBreakdown")}</p>
              <h2>{money(activeDebtMinor)}</h2>
            </div>
            <span className="tag">{t("dashboard.estimate")}</span>
          </div>
          <svg
            className="breakdown-chart"
            viewBox="0 0 300 18"
            role="img"
            aria-labelledby="breakdown-title"
          >
            <title id="breakdown-title">
              {t("dashboard.debtBreakdown")}:{" "}
              {formatDisplayMoney(
                aggregate.principalRemainingMinor,
                state,
                workspace,
                locale,
              )}{" "}
              {t("dashboard.principal")},{" "}
              {formatDisplayMoney(
                aggregate.interestRemainingMinor,
                state,
                workspace,
                locale,
              )}{" "}
              {t("dashboard.interest")}
            </title>
            <rect
              x="0"
              y="0"
              width={300 * principalShare}
              height="18"
              rx="8"
              fill="var(--chart-principal)"
            />
            <rect
              x={300 * principalShare}
              y="0"
              width={300 * (1 - principalShare)}
              height="18"
              rx="8"
              fill="var(--chart-interest)"
            />
          </svg>
          <table className="chart-table">
            <tbody>
              <tr>
                <th>{t("dashboard.principal")}</th>
                <td>{money(aggregate.principalRemainingMinor)}</td>
              </tr>
              <tr>
                <th>{t("dashboard.totalInterest")}</th>
                <td>{money(aggregate.interestRemainingMinor)}</td>
              </tr>
            </tbody>
          </table>
        </article>
        <article className="panel-card">
          <div className="card-heading">
            <div>
              <p className="eyebrow">{t("dashboard.timeline")}</p>
              <h2>{money(aggregate.monthlyObligationsMinor)}</h2>
            </div>
            <span className="small muted">{t("dashboard.scheduled")}</span>
          </div>
          <PaymentTimeline
            entries={unpaidPayments}
            state={state}
            workspace={workspace}
            language={state.language}
            locale={locale}
            detailsLabel={t("dashboard.timelineDetails")}
          />
        </article>
      </div>
      {aggregate.overdueCount > 0 && (
        <div className="attention-banner" role="status">
          <div>
            <strong>
              {aggregate.overdueCount} · {t("dashboard.overdue")}
            </strong>
            <p>
              {
                nextPayments.find((entry) => entry.status === "Overdue")
                  ?.loanName
              }{" "}
              · {t("calendar.lateInterest")}:{" "}
              {formatDisplayMoney(
                nextPayments.find((entry) => entry.status === "Overdue")
                  ?.lateInterestMinor ?? 0,
                state,
                workspace,
                locale,
              )}
            </p>
          </div>
          <button
            type="button"
            className="text-button"
            onClick={() => go("calendar")}
          >
            {t("nav.calendar")} →
          </button>
        </div>
      )}
      <div className="board-heading">
        <div>
          <p className="eyebrow">
            {t("common.loans")} · <span>{shownCurrency}</span>
          </p>
          <h2>{t("dashboard.statusBoard")}</h2>
          <p className="small muted">{t("dashboard.boardCaption")}</p>
        </div>
        <span>
          {workspace.loans.length} {t("common.loans")}
        </span>
      </div>
      <div className="status-board">
        {statusGroups.map((group) => {
          const rows = workspace.loans.filter((loan) =>
            group.status.includes(aggregate.loanStatuses[loan.id] ?? "Active"),
          );
          return (
            <section
              className={`status-lane ${group.className}`}
              key={group.label}
            >
              <h3>
                {group.label}
                <span className="lane-count">{rows.length}</span>
              </h3>
              {rows.map((loan) => {
                const status = aggregate.loanStatuses[loan.id] ?? "Active";
                const next = aggregate.calendarEntries.find(
                  (entry) =>
                    entry.loanId === loan.id && entry.status !== "Paid",
                );
                return (
                  <article className="loan-card" key={loan.id}>
                    <div className="card-heading">
                      <strong>{loan.name}</strong>
                      {statusBadge(status, t(statusLabels[status]))}
                    </div>
                    {loan.description && (
                      <p className="loan-description">{loan.description}</p>
                    )}
                    <div className="loan-card-details">
                      <span>
                        <small>{t("dashboard.activeDebt")}</small>
                        <strong>{money(remainingForLoan(loan))}</strong>
                      </span>
                      <span>
                        <small>{t("common.dueDate")}</small>
                        <strong>
                          {next
                            ? `${formatLocaleDate(next.installment.dueDate, state.language)} · ${money(next.installment.amountMinor)}`
                            : t("calendar.paid")}
                        </strong>
                      </span>
                    </div>
                  </article>
                );
              })}
              {rows.length === 0 && (
                <p className="small muted">{t("common.empty")}</p>
              )}
            </section>
          );
        })}
      </div>
      <div className="bottom-grid">
        <section className="panel-card">
          <div className="card-heading payment-heading">
            <div>
              <p className="eyebrow">{t("dashboard.upcoming")}</p>
              <h2>{t("dashboard.paymentDates")}</h2>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => go("calendar")}
            >
              {t("dashboard.viewDates")} →
            </button>
          </div>
          <div className="payment-list">
            {nextPayments.slice(0, 3).map((entry) => (
              <div
                className="payment-row"
                key={`${entry.loanId}-${entry.installment.index}`}
              >
                <span>
                  {formatLocaleDate(entry.installment.dueDate, state.language)}{" "}
                  · {t(statusLabels[entry.status])}
                </span>
                <strong>{entry.loanName}</strong>
                <b>{money(entry.installment.amountMinor)}</b>
              </div>
            ))}
            {nextPayments.length === 0 && (
              <p className="muted">{t("calendar.empty")}</p>
            )}
          </div>
        </section>
        {mastery}
        <section className="quest-promo">
          <span aria-hidden="true" className="quest-icon">
            ✧
          </span>
          <div>
            <p className="eyebrow">{t("dashboard.tips")}</p>
            <h2>
              {highestRateLoan ? highestRateLoan.name : t("dashboard.tips")}
            </h2>
            <p>{highestRateLoan ? t("loans.helperText") : t("common.empty")}</p>
            <button
              type="button"
              className="text-button"
              onClick={() => go("quest")}
            >
              {t("nav.quest")} →
            </button>
          </div>
        </section>
      </div>
    </section>
  );
}

function PaymentTimeline({
  entries,
  state,
  workspace,
  language,
  locale,
  detailsLabel,
}: {
  entries: ReturnType<typeof aggregateWorkspace>["calendarEntries"];
  state: AppState;
  workspace: Workspace;
  language: Language;
  locale: string;
  detailsLabel: string;
}) {
  const months = new Map<string, number>();
  for (const entry of entries) {
    const month = entry.installment.dueDate.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + entry.installment.amountMinor);
  }
  const rows = [...months.entries()].slice(0, 6);
  const max = Math.max(1, ...rows.map(([, amount]) => amount));
  return (
    <div>
      <svg
        className="timeline-chart"
        viewBox={`0 0 ${Math.max(1, rows.length) * 48} 100`}
        role="img"
        aria-label={rows
          .map(
            ([month, amount]) =>
              `${month}: ${formatDisplayMoney(amount, state, workspace, locale)}`,
          )
          .join("; ")}
      >
        {rows.map(([month, amount], index) => {
          const height = (amount / max) * 64;
          const label = new Intl.DateTimeFormat(
            language === "es" ? "es-CO" : "en-US",
            { month: "short", timeZone: "UTC" },
          ).format(new Date(`${month}-01T00:00:00Z`));
          return (
            <g key={month}>
              <rect
                x={index * 48 + 8}
                y={72 - height}
                width="28"
                height={height}
                rx="5"
                fill={
                  [
                    "var(--chart-extra-1)",
                    "var(--chart-extra-2)",
                    "var(--chart-extra-3)",
                    "var(--chart-extra-4)",
                    "var(--chart-extra-5)",
                    "var(--chart-extra-6)",
                  ][index % 6]
                }
              />
              <text x={index * 48 + 22} y="94" textAnchor="middle">
                {label}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="timeline-details">
        <summary>{detailsLabel}</summary>
        <table className="chart-table">
          <thead>
            <tr>
              <th>{language === "es" ? "Mes" : "Month"}</th>
              <th>{language === "es" ? "Pagos" : "Payments"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([month, amount]) => (
              <tr key={month}>
                <th>{month}</th>
                <td>{formatDisplayMoney(amount, state, workspace, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function LoanEditor({
  loan,
  locked,
  state,
  workspace,
  language,
  t,
  onSave,
  onClose,
}: {
  loan?: Loan;
  locked: boolean;
  state: AppState;
  workspace: Workspace;
  language: Language;
  t: (key: TranslationKey) => string;
  onSave: (loan: Loan) => Promise<boolean>;
  onClose: () => void;
}) {
  const [conversion] = useState(() => editorCurrency(state, workspace));
  const initialPrincipal = loan
    ? editorAmount(loan.principalMinor, conversion)
    : "";
  const [fields, setFields] = useState<LoanDraftFields>(() =>
    loan
      ? {
          name: loan.name,
          description: loan.description,
          principal: initialPrincipal,
          termMonths: String(loan.termMonths),
          ratePercent: String(loan.rate * 100),
          rateBasis: loan.rateBasis,
          interestType: loan.interestType,
          penaltyRatePercent: String(loan.penaltyRateAnnual * 100),
          firstDueDate: loan.firstDueDate,
        }
      : {
          name: "",
          description: "",
          principal: "",
          termMonths: "3",
          ratePercent: "0",
          rateBasis: workspace.region === "CO" ? "effective_annual" : "apr",
          interestType: "compound",
          penaltyRatePercent: "0",
          firstDueDate: todayDate(),
        },
  );
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [helperOpen, setHelperOpen] = useState(false);
  const update = <Key extends keyof LoanDraftFields>(
    key: Key,
    value: LoanDraftFields[Key],
  ) => setFields((current) => ({ ...current, [key]: value }));
  const loanDraft: Loan = {
    id: loan?.id ?? "preview",
    name: fields.name,
    description: fields.description,
    principalMinor:
      loan && fields.principal === initialPrincipal
        ? loan.principalMinor
        : minorUnitsFromEditorInput(fields.principal, conversion),
    termMonths: Number(fields.termMonths),
    rate: Number(fields.ratePercent) / 100,
    rateBasis: fields.rateBasis,
    interestType: fields.interestType,
    penaltyRateAnnual: Number(fields.penaltyRatePercent) / 100,
    firstDueDate: fields.firstDueDate,
    createdAt: loan?.createdAt ?? todayDate(),
  };
  const validationIssues = validateLoan(loanDraft);
  const preview =
    validationIssues.length === 0
      ? generateSchedule(loanDraft, workspace.baseCurrency)
      : [];
  const totalInterest = preview.reduce(
    (sum, installment) => sum + installment.interestMinor,
    0,
  );
  const errors = new Map(
    issues.map((issue) => [issue.field, validationMessage(issue, t)]),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextIssues = validateLoan(loanDraft);
    setIssues(nextIssues);
    if (nextIssues.length > 0) return;
    if (await onSave(loanDraft)) onClose();
  }

  function applyPreset(rate: number, basis: Loan["rateBasis"]) {
    update("ratePercent", String(rate * 100));
    setFields((current) => ({ ...current, rateBasis: basis }));
  }

  return (
    <Dialog
      title={loan ? t("loans.edit") : t("loans.add")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            form="loan-editor-form"
            className="button primary"
          >
            {t("common.save")}
          </button>
        </>
      }
    >
      <AuditNote record={loan} t={t} />
      <form
        id="loan-editor-form"
        className="form-grid"
        onSubmit={submit}
        noValidate
      >
        <Field label={t("loans.name")} error={errors.get("name")}>
          <input
            id="loan-name"
            data-dialog-autofocus
            required
            value={fields.name}
            onChange={(event) => update("name", event.target.value)}
            aria-invalid={Boolean(errors.get("name"))}
          />
        </Field>
        <Field label={t("loans.description")}>
          <input
            id="loan-description"
            value={fields.description}
            onChange={(event) => update("description", event.target.value)}
          />
        </Field>
        <Field
          label={t("loans.principal")}
          error={errors.get("principalMinor")}
        >
          <input
            id="loan-principal"
            type="number"
            min="0"
            step={10 ** -decimalPlaces(conversion.currency)}
            value={fields.principal}
            disabled={locked}
            onChange={(event) => update("principal", event.target.value)}
            aria-invalid={Boolean(errors.get("principalMinor"))}
          />
        </Field>
        <p className="form-note wide">
          {t("currency.input").replace("{currency}", conversion.currency)}
        </p>
        <Field label={t("loans.term")} error={errors.get("termMonths")}>
          <input
            id="loan-term"
            type="number"
            min="1"
            step="1"
            value={fields.termMonths}
            disabled={locked}
            onChange={(event) => update("termMonths", event.target.value)}
            aria-invalid={Boolean(errors.get("termMonths"))}
          />
        </Field>
        <Field label={t("loans.rate")} error={errors.get("rate")}>
          <input
            id="loan-rate"
            type="number"
            min="0"
            step="0.01"
            value={fields.ratePercent}
            disabled={locked}
            onChange={(event) => update("ratePercent", event.target.value)}
            aria-invalid={Boolean(errors.get("rate"))}
          />
        </Field>
        <Field label={t("loans.rateBasis")} error={errors.get("rateBasis")}>
          <select
            id="loan-rate-basis"
            value={fields.rateBasis}
            disabled={locked}
            onChange={(event) =>
              update(
                "rateBasis",
                event.target.value as LoanDraftFields["rateBasis"],
              )
            }
          >
            <option value="monthly_nominal">{t("loans.monthlyRate")}</option>
            <option value="effective_annual">
              {t("loans.effectiveAnnual")}
            </option>
            <option value="apr">{t("loans.apr")}</option>
          </select>
        </Field>
        <Field label={t("loans.interestType")}>
          <select
            id="loan-interest-type"
            value={fields.interestType}
            disabled={locked}
            onChange={(event) =>
              update(
                "interestType",
                event.target.value as LoanDraftFields["interestType"],
              )
            }
          >
            <option value="simple">{t("loans.simple")}</option>
            <option value="compound">{t("loans.compound")}</option>
          </select>
        </Field>
        <Field
          label={t("loans.penaltyRate")}
          error={errors.get("penaltyRateAnnual")}
        >
          <input
            id="loan-penalty-rate"
            type="number"
            min="0"
            step="0.01"
            value={fields.penaltyRatePercent}
            disabled={locked}
            onChange={(event) =>
              update("penaltyRatePercent", event.target.value)
            }
            aria-invalid={Boolean(errors.get("penaltyRateAnnual"))}
          />
        </Field>
        <Field
          label={t("loans.firstDueDate")}
          error={errors.get("firstDueDate")}
        >
          <input
            id="loan-first-due-date"
            type="date"
            value={fields.firstDueDate}
            disabled={locked}
            onChange={(event) => update("firstDueDate", event.target.value)}
            aria-invalid={Boolean(errors.get("firstDueDate"))}
          />
        </Field>
        {locked && <p className="form-note wide">{t("loans.lockedTerms")}</p>}
        <div className="preview-card wide">
          <span>{t("loans.payment")}</span>
          <strong>
            {preview[0]
              ? formatEditorMoney(preview[0].amountMinor, conversion, language)
              : "—"}
          </strong>
          <span>
            {t("loans.totalInterest")}:{" "}
            {formatEditorMoney(totalInterest, conversion, language)}
          </span>
        </div>
        {!locked && (
          <div className="helper-block wide">
            <button
              type="button"
              className="text-button"
              aria-expanded={helperOpen}
              onClick={() => setHelperOpen((open) => !open)}
            >
              {t("loans.rateHelper")}
            </button>
            {helperOpen && (
              <div className="helper-panel">
                <p>{t("loans.helperText")}</p>
                <p className="small">
                  <strong>{t("loans.rateDisclaimer")}</strong>
                </p>
                {referenceRates
                  .filter((preset) => preset.region === workspace.region)
                  .map((preset) => (
                    <button
                      type="button"
                      className="button secondary"
                      key={preset.id}
                      onClick={() => applyPreset(preset.rate, preset.rateBasis)}
                    >
                      {t(
                        preset.region === "CO"
                          ? "loans.rateColombia"
                          : "loans.rateUnitedStates",
                      )}
                      : {(preset.rate * 100).toFixed(2)}% ·{" "}
                      {preset.asOf.slice(0, 7)}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
        {issues.length > 0 && (
          <div className="validation-summary wide" role="alert">
            {issues.map((issue) => (
              <p key={issue.field}>{validationMessage(issue, t)}</p>
            ))}
          </div>
        )}
      </form>
    </Dialog>
  );
}

function IncomeEditor({
  entry,
  state,
  workspace,
  t,
  onSave,
  onClose,
}: {
  entry?: IncomeEntry;
  state: AppState;
  workspace: Workspace;
  t: (key: TranslationKey) => string;
  onSave: (entry: IncomeEntry) => Promise<boolean>;
  onClose: () => void;
}) {
  const [conversion] = useState(() => editorCurrency(state, workspace));
  const initialAmount = entry
    ? editorAmount(entry.amountMinor, conversion)
    : "";
  const [fields, setFields] = useState<IncomeDraftFields>(() =>
    entry
      ? {
          source: entry.source,
          description: entry.description,
          amount: initialAmount,
          dateReceived: entry.dateReceived,
          frequency: entry.frequency,
        }
      : {
          source: "",
          description: "",
          amount: "",
          dateReceived: todayDate(),
          frequency: "recurring",
        },
  );
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const amountMinor =
    entry && fields.amount === initialAmount
      ? entry.amountMinor
      : minorUnitsFromEditorInput(fields.amount, conversion);
  const [validation] = [validateIncome({ ...fields, amountMinor })];
  const errors = new Map(
    issues.map((issue) => [issue.field, validationMessage(issue, t)]),
  );
  function update<Key extends keyof IncomeDraftFields>(
    key: Key,
    value: IncomeDraftFields[Key],
  ) {
    setFields((current) => ({ ...current, [key]: value }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextIssues = validateIncome({ ...fields, amountMinor });
    setIssues(nextIssues);
    if (nextIssues.length > 0) return;
    const saved = await onSave({
      id: entry?.id ?? makeId(),
      ...fields,
      amountMinor,
    });
    if (saved) onClose();
  }

  return (
    <Dialog
      title={entry ? t("common.edit") : t("income.add")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            form="income-editor-form"
            className="button primary"
          >
            {t("common.save")}
          </button>
        </>
      }
    >
      <AuditNote record={entry} t={t} />
      <form
        id="income-editor-form"
        className="form-grid"
        onSubmit={submit}
        noValidate
      >
        <Field label={t("income.source")} error={errors.get("source")}>
          <input
            id="income-source"
            data-dialog-autofocus
            value={fields.source}
            onChange={(event) => update("source", event.target.value)}
            aria-invalid={Boolean(errors.get("source"))}
          />
        </Field>
        <Field label={t("income.description")}>
          <input
            id="income-description"
            value={fields.description}
            onChange={(event) => update("description", event.target.value)}
          />
        </Field>
        <Field label={t("income.amount")} error={errors.get("amountMinor")}>
          <input
            id="income-amount"
            type="number"
            min="0"
            step={10 ** -decimalPlaces(conversion.currency)}
            value={fields.amount}
            onChange={(event) => update("amount", event.target.value)}
            aria-invalid={Boolean(errors.get("amountMinor"))}
          />
        </Field>
        <p className="form-note wide">
          {t("currency.input").replace("{currency}", conversion.currency)}
        </p>
        <Field label={t("income.date")} error={errors.get("dateReceived")}>
          <input
            id="income-date"
            type="date"
            value={fields.dateReceived}
            onChange={(event) => update("dateReceived", event.target.value)}
            aria-invalid={Boolean(errors.get("dateReceived"))}
          />
        </Field>
        <Field label={t("income.frequency")} error={errors.get("frequency")}>
          <select
            id="income-frequency"
            value={fields.frequency}
            onChange={(event) =>
              update(
                "frequency",
                event.target.value as IncomeDraftFields["frequency"],
              )
            }
          >
            <option value="recurring">{t("income.recurring")}</option>
            <option value="one_time">{t("income.oneTime")}</option>
          </select>
        </Field>
        {validation.length > 0 && issues.length > 0 && (
          <div className="validation-summary wide" role="alert">
            {issues.map((issue) => (
              <p key={issue.field}>{validationMessage(issue, t)}</p>
            ))}
          </div>
        )}
      </form>
    </Dialog>
  );
}

type AuthState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; manager: SessionManager };

async function connectAuth(): Promise<{
  manager: SessionManager;
  session: Session | null;
} | null> {
  try {
    const manager = new SessionManager(await loadConfig());
    return { manager, session: await manager.restore() };
  } catch {
    return null;
  }
}

// eslint-disable-next-line complexity
export default function App() {
  const [repository, setRepository] = useState<StorageRepository | null>(null);
  const [localState, setState] = useState<AppState | null>(null);
  const [auth, setAuth] = useState<AuthState>({ status: "loading" });
  const [authAttempt, setAuthAttempt] = useState(0);
  const [session, setSession] = useState<Session | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [storageMode, setStorageMode] = useState<StorageMode>("memory");
  const [view, setView] = useState<ViewName>(getViewFromHash);
  const [highlight, setHighlight] = useState(() => parseHash().highlight);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [loanDialog, setLoanDialog] = useState<Loan | "new" | null>(null);
  const [incomeDialog, setIncomeDialog] = useState<IncomeEntry | "new" | null>(
    null,
  );
  const [upgradePrompt, setUpgradePrompt] = useState(false);
  const [masteryChallenge, setMasteryChallenge] = useState<number | null>(null);
  /** A language picked on the workspace screen, not saved until Continue. */
  const [pickedLanguage, setPickedLanguage] = useState<Language | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const resolvedTheme = useResolvedTheme(localState?.theme ?? "light");
  useSystemBars(resolvedTheme);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    let active = true;
    void connectAuth().then((result) => {
      if (!active) return;
      setSession(result?.session ?? null);
      setAuth(
        result
          ? { status: "ready", manager: result.manager }
          : { status: "error" },
      );
    });
    return () => {
      active = false;
    };
  }, [authAttempt]);

  const manager = auth.status === "ready" ? auth.manager : null;
  const endSession = useCallback(
    (expired: boolean) => {
      manager?.signOut();
      setSession(null);
      setSessionExpired(expired);
      setMasteryChallenge(null);
    },
    [manager],
  );
  const signInId = session?.signInId;
  const lockedWorkspace = session?.workspace;
  const apiClient = useMemo(
    () =>
      manager
        ? new ApiClient(
            apiOptionsFor(manager, signInId, () => endSession(true)),
          )
        : null,
    [manager, signInId, endSession],
  );
  const businessStore = useMemo(
    () => (apiClient ? new BusinessStore(apiClient) : null),
    [apiClient],
  );
  const businessSettingsStore = useMemo(
    () => (apiClient ? new BusinessSettingsStore(apiClient) : null),
    [apiClient],
  );
  const whenSaved = useCallback(
    () => apiClient?.whenSaved() ?? Promise.resolve(),
    [apiClient],
  );
  const reportSources = useMemo(
    () =>
      businessStore && businessSettingsStore
        ? {
            store: businessStore,
            settingsStore: businessSettingsStore,
            whenSaved,
          }
        : null,
    [businessStore, businessSettingsStore, whenSaved],
  );
  const profileStore = useMemo(
    () => (apiClient ? new ProfileStore(apiClient) : null),
    [apiClient],
  );
  const personId = session?.user.id ?? null;
  const profile = useProfile(profileStore, personId);
  const profileHistory = useProfileHistory(
    profileStore,
    profile.loaded ? personId : null,
    String(profile.revision),
  );

  const preferencesStore = useMemo(
    () => (apiClient ? new PreferencesStore(apiClient) : null),
    [apiClient],
  );
  const challengeStore = useMemo(
    () => (apiClient ? new ChallengeStore(apiClient) : null),
    [apiClient],
  );

  useEffect(() => {
    let active = true;
    async function initialize() {
      const setup = await createBrowserRepository();
      if (!active) return;
      setRepository(setup.repository);
      const initialState = createInitialState(todayDate());
      try {
        const stored = await setup.repository.load(initialState);
        if (active) {
          setState(stored);
          setStorageMode(setup.repository.mode);
          setLoading(false);
        }
      } catch (caught) {
        if (active) {
          setError(
            caught instanceof RecoveryRequiredError
              ? caught.message
              : errorText(caught),
          );
          setRecovery(caught instanceof RecoveryRequiredError);
          setLoading(false);
        }
      }
    }
    void initialize();
    return () => {
      active = false;
    };
  }, []);

  // A session saved before the lock has no sign-in id yet.
  useEffect(() => {
    if (!manager || !session || session.signInId) return;
    queueMicrotask(() => {
      manager.adoptLegacySession();
      setSession(manager.current());
    });
  }, [manager, session]);

  // Nothing open or unsaved carries over to another sign-in or workspace.
  const sessionKey = `${signInId}:${lockedWorkspace}`;
  const [screenKey, setScreenKey] = useState(sessionKey);
  if (screenKey !== sessionKey) {
    setScreenKey(sessionKey);
    setLoanDialog(null);
    setIncomeDialog(null);
    setUpgradePrompt(false);
    setMasteryChallenge(null);
    setPickedLanguage(null);
    setSaveFailed(false);
    // A load error has no state behind it, and must stay on screen.
    if (localState) setError("");
  }

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHash();
      setView(next.view);
      setHighlight(next.highlight);
      if (next.view !== "quest") setMasteryChallenge(null);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Business settings belong to Small Business, so Personal never stays on that page.
  const leaveSettings =
    view === "business-settings" && lockedWorkspace === "personal";
  useEffect(() => {
    if (leaveSettings) window.location.hash = "dashboard";
  }, [leaveSettings]);

  useBackButton(leaveSettings ? null : view, sessionKey);

  const isCurrent = useCallback(
    () => manager !== null && manager.current()?.signInId === signInId,
    [manager, signInId],
  );

  /** Saves to this browser, unless the sign-in that asked has been replaced. */
  const writeLocal = useCallback(
    async (update: (current: AppState) => AppState): Promise<boolean> => {
      if (!repository || !manager) return false;
      let applied = false;
      const next = await repository.update((current) => {
        if (!isCurrent()) return current;
        applied = true;
        return update(inWorkspace(current, manager.current()?.workspace));
      });
      setState(next);
      setStorageMode(repository.mode);
      return applied;
    },
    [repository, manager, isCurrent],
  );
  async function persist(
    update: (current: AppState) => AppState,
  ): Promise<boolean> {
    if (!repository) return false;
    try {
      const applied = await writeLocal(update);
      if (applied) setError("");
      return applied;
    } catch (caught) {
      if (!isCurrent()) return false;
      setError(
        caught instanceof Error
          ? `${t("storage.writeError")} ${errorText(caught)}`
          : t("storage.writeError"),
      );
      setStorageMode(repository.mode);
      return false;
    }
  }

  const preferences = usePreferences(
    preferencesStore,
    localState ? signInId : undefined,
    {
      // A failed copy is reported; the session still uses the loaded record.
      remember: async (record) => {
        if (record) await remember(record);
      },
      apply: matchSession,
    },
  );
  const reloadPreferences = preferences.reload;

  /** Copies an account's choices to this browser. False if that failed. */
  async function remember(choices: PreferenceChanges, region?: Region) {
    if (!personId) return false;
    const remembering = { owner: personId, today: todayDate(), region };
    return persist((current) =>
      rememberPreferences(current, choices, remembering),
    );
  }

  /** Makes the lock match a freshly loaded record. */
  function matchSession(record: Preferences | null): string | undefined {
    if (!manager || !isCurrent()) return undefined;
    const locked = manager.current()?.workspace;
    if (!record) {
      if (locked) manager.releaseWorkspace();
    } else if (!locked) manager.chooseWorkspace(record.workspace);
    else if (locked !== record.workspace)
      manager.switchWorkspace(record.workspace);
    const now = manager.current();
    setSession(now);
    return now?.signInId;
  }

  // Nothing from the workspace shows or loads before the record is restored.
  const inUse = preferences.preferences;
  const restored = inUse !== null;
  const challenges = useChallengeProgress(
    challengeStore,
    restored,
    localState?.activeMode ?? "personal",
  );
  const business = useBusinessData(
    businessStore,
    restored && lockedWorkspace === "business",
  );
  const businessReady =
    business.state.status === "ready" ? business.state.data : null;
  const state = useMemo(() => {
    if (!localState) return null;
    const chosen = inUse
      ? withChoices(localState, {
          currency: inUse.currency,
          language: inUse.language,
        })
      : localState;
    return withBusinessData(
      inWorkspace(chosen, lockedWorkspace),
      lockedWorkspace === "business" ? businessReady : null,
    );
  }, [localState, inUse, lockedWorkspace, businessReady]);

  // Other tabs share the sign-in, so this one follows them.
  const shownSession = useRef(session);
  useEffect(() => {
    shownSession.current = session;
  }, [session]);
  useEffect(
    () =>
      manager?.subscribe(() => {
        const follow = () => {
          const next = manager.current();
          const shown = shownSession.current;
          setSession(next);
          setSessionExpired(false);
          if (
            next?.signInId !== shown?.signInId ||
            next?.workspace !== shown?.workspace
          )
            reloadPreferences();
        };
        if (!repository) return follow();
        void repository
          .refresh()
          .then(setState)
          // Unreadable data is reported by the next save.
          .catch(() => undefined)
          .finally(follow);
      }),
    [manager, repository, reloadPreferences],
  );

  const needsChoices =
    session !== null && !session.workspace && preferences.status !== "loading";
  const starting =
    localState && session
      ? startingPreferences(localState, session.user.id)
      : null;
  const language =
    needsChoices && starting
      ? (pickedLanguage ?? starting.language)
      : (state?.language ?? "en");
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const t = (key: TranslationKey) => translate(language, platformKey(key));
  // Only a fresh, successful load can say the name is missing.
  const nameNotice =
    profile.loaded && !profile.profile?.name ? <NameNotice t={t} /> : null;
  const workspace = state ? state.workspaces[state.activeMode] : null;
  const phoneNotice =
    view === "dashboard" && state?.activeMode === "personal" ? (
      <PhoneDataNotice closable t={t} />
    ) : null;
  const aggregate = workspace
    ? aggregateWorkspace(
        workspace.loans,
        workspace.payments,
        workspace.income,
        workspace.baseCurrency,
        todayDate(),
      )
    : null;

  const reportRateError = useCallback(
    (message: string) => {
      if (isCurrent()) setError(message);
    },
    [isCurrent],
  );
  // Records from before the preferences, or still loading, set no reminders.
  const recordsReady =
    restored &&
    state?.activeMode === lockedWorkspace &&
    (lockedWorkspace === "personal" || businessReady !== null);
  const reminders = useAppReminders({
    authReady: auth.status === "ready",
    session,
    preferences,
    preferencesStore,
    records: recordsReady ? workspace : null,
    language,
    isCurrent,
    refreshRecords: business.refresh,
  });
  const signedOut = auth.status === "ready" && !session;
  useEffect(() => {
    void clearExports();
  }, [signedOut]);

  useLiveExchangeRate(
    restored ? (workspace?.baseCurrency ?? null) : null,
    restored ? (workspace?.displayCurrency ?? null) : null,
    writeLocal,
    reportRateError,
  );

  async function go(nextView: ViewName) {
    writeHash(nextView);
    setView(nextView);
    setHighlight(undefined);
  }

  /** Small Business searches on the server; Personal searches the local data. */
  function searchRecords(text: string): Promise<SearchResult[]> {
    if (state?.activeMode === "business" && apiClient)
      return searchRemote(apiClient, text);
    return Promise.resolve(workspace ? searchLocal(workspace, text) : []);
  }

  function openResult(result: SearchResult) {
    const next = result.kind === "loan" ? "loans" : "income";
    window.location.hash = `${next}/${result.id}`;
  }

  /** Continue on the workspace screen. */
  async function chooseWorkspace(
    region: Region | undefined,
    choices: Preferences,
  ) {
    setSaveFailed(false);
    let saved: Preferences | null;
    try {
      saved = await preferences.save(choices);
    } catch {
      if (isCurrent()) setSaveFailed(true);
      return;
    }
    if (!saved) return;
    // Without the browser's copy there is nothing to open yet.
    if (!(await remember(saved, region))) return;
    if (!manager || !isCurrent()) return;
    manager.chooseWorkspace(saved.workspace);
    setSession(manager.current());
    void go("dashboard");
  }

  /** Saves changed choices and puts them in use. Rejects if they were not saved. */
  async function savePreferences(changes: PreferenceChanges) {
    setSaveFailed(false);
    const saved = await preferences.save(changes);
    if (!saved || !manager) return;
    await remember(sentChoices(saved, changes));
    if (!isCurrent()) return;
    if (!changes.workspace || changes.workspace === lockedWorkspace) return;
    manager.switchWorkspace(changes.workspace);
    const next = manager.current();
    if (next?.signInId) preferences.carryOver(next.signInId);
    setSession(next);
    void go("dashboard");
    // The Save button can be far down a phone's screen.
    scrollToTop();
  }

  function saveFromTopBar(changes: PreferenceChanges) {
    savePreferences(changes).catch(() => {
      if (isCurrent()) setSaveFailed(true);
    });
  }

  const remoteStore = lockedWorkspace === "business" ? businessStore : null;

  /** A save sent before a sign-out cannot be recalled, but changes nothing here. */
  async function saveRemote(action: () => Promise<void>): Promise<boolean> {
    try {
      await action();
    } catch (caught) {
      if (isCurrent()) setError(`${t("api.saveError")} ${errorText(caught)}`);
      return false;
    }
    if (!isCurrent()) return false;
    setError("");
    return true;
  }

  function changeShared(apply: Parameters<typeof business.change>[0]) {
    if (isCurrent()) business.change(apply);
  }

  async function saveLoan(loan: Loan): Promise<boolean> {
    if (!workspace || !state) return false;
    const existing = workspace.loans.find((item) => item.id === loan.id);
    if (!existing) {
      const limit = canCreateActiveLoan(
        state.activeMode,
        workspace.loans,
        workspace.membershipUpgraded,
        workspace.payments,
      );
      if (!limit.allowed) {
        setUpgradePrompt(true);
        return false;
      }
    }
    if (remoteStore) {
      return saveRemote(async () => {
        const saved = existing
          ? await remoteStore.updateLoan({ ...loan, id: existing.id })
          : await remoteStore.createLoan(loan);
        changeShared((data) => ({
          ...data,
          loans: upsertById(data.loans, saved),
        }));
      });
    }
    return persist((current) =>
      updateActiveWorkspace(current, (activeWorkspace) => ({
        ...activeWorkspace,
        loans: upsertById(
          activeWorkspace.loans,
          existing
            ? { ...loan, id: existing.id, createdAt: existing.createdAt }
            : { ...loan, id: makeId() },
        ),
      })),
    );
  }

  async function deleteLoan(loan: Loan) {
    if (!workspace) return;
    const paidCount = workspace.payments.filter(
      (payment) => payment.loanId === loan.id,
    ).length;
    const message = t("loans.deleteConfirm").replace(
      "{count}",
      String(paidCount),
    );
    if (!window.confirm(message)) return;
    if (remoteStore) {
      await saveRemote(async () => {
        await remoteStore.deleteLoan(loan.id);
        changeShared((data) => ({
          ...data,
          loans: removeById(data.loans, loan.id),
          payments: data.payments.filter(
            (payment) => payment.loanId !== loan.id,
          ),
        }));
      });
      return;
    }
    await persist((current) =>
      updateActiveWorkspace(current, (currentWorkspace) => ({
        ...currentWorkspace,
        loans: removeById(currentWorkspace.loans, loan.id),
        payments: currentWorkspace.payments.filter(
          (payment) => payment.loanId !== loan.id,
        ),
      })),
    );
  }

  async function saveIncome(entry: IncomeEntry): Promise<boolean> {
    if (remoteStore) {
      const existing = workspace?.income.some((item) => item.id === entry.id);
      return saveRemote(async () => {
        const saved = existing
          ? await remoteStore.updateIncome(entry)
          : await remoteStore.createIncome(entry);
        changeShared((data) => ({
          ...data,
          income: upsertById(data.income, saved),
        }));
      });
    }
    return persist((current) =>
      updateActiveWorkspace(current, (activeWorkspace) => ({
        ...activeWorkspace,
        income: upsertById(activeWorkspace.income, entry),
      })),
    );
  }

  async function deleteIncome(entry: IncomeEntry) {
    if (!window.confirm(t("income.deleteConfirm"))) return;
    if (remoteStore) {
      await saveRemote(async () => {
        await remoteStore.deleteIncome(entry.id);
        changeShared((data) => ({
          ...data,
          income: removeById(data.income, entry.id),
        }));
      });
      return;
    }
    await persist((current) =>
      updateActiveWorkspace(current, (activeWorkspace) => ({
        ...activeWorkspace,
        income: removeById(activeWorkspace.income, entry.id),
      })),
    );
  }

  async function markPaid(loanId: string, installmentIndex: number) {
    if (!workspace) return;
    const loan = workspace.loans.find((item) => item.id === loanId);
    if (!loan) return;
    const installment = generateSchedule(loan, workspace.baseCurrency).find(
      (item) => item.index === installmentIndex,
    );
    if (!installment) return;
    const payment = settleInstallment(
      loan.id,
      installment,
      todayDate(),
      loan.penaltyRateAnnual,
    );
    if (remoteStore) {
      const settled = workspace.payments.some(
        (item) =>
          item.loanId === loan.id && item.installmentIndex === installmentIndex,
      );
      if (settled) return;
      await saveRemote(async () => {
        const saved = await remoteStore.settle(payment);
        changeShared((data) => ({
          ...data,
          payments: [...data.payments, saved],
        }));
      });
      return;
    }
    await persist((current) => {
      const currentWorkspace = current.workspaces[current.activeMode];
      if (
        currentWorkspace.payments.some(
          (item) =>
            item.loanId === loan.id &&
            item.installmentIndex === installmentIndex,
        )
      )
        return current;
      return {
        ...current,
        workspaces: {
          ...current.workspaces,
          [current.activeMode]: {
            ...currentWorkspace,
            payments: [...currentWorkspace.payments, payment],
          },
        },
      };
    });
  }

  async function resetApp() {
    if (!state || !repository || !window.confirm(t("common.resetConfirm")))
      return;
    // The sign-in may have changed while the question was open.
    if (!isCurrent()) return;
    const fresh = resetState(todayDate(), {
      personal: state.workspaces.personal.region,
      business: state.workspaces.business.region,
    });
    try {
      // The account's choices are kept, so they are applied again straight away.
      const next = await repository.reset(
        inUse && personId
          ? rememberPreferences(fresh, inUse, {
              owner: personId,
              today: todayDate(),
            })
          : fresh,
      );
      setState(next);
      setStorageMode(repository.mode);
      if (!isCurrent()) return;
      setError("");
      void go("dashboard");
    } catch (caught) {
      if (isCurrent())
        setError(`${t("storage.writeError")} ${errorText(caught)}`);
    }
  }

  function signOut() {
    endSession(false);
  }

  /** The sign-in screen's language stays in this browser. */
  async function updateSignedOutLanguage(next: Language) {
    await persist((current) => ({
      ...current,
      language: next,
      signedOutLanguage: next,
    }));
  }

  async function updateTheme(nextTheme: Theme) {
    await persist((current) => ({ ...current, theme: nextTheme }));
  }

  async function acceptUpgrade() {
    const accepted = await persist((current) => ({
      ...current,
      workspaces: {
        ...current.workspaces,
        [current.activeMode]: {
          ...current.workspaces[current.activeMode],
          membershipUpgraded: true,
        },
      },
    }));
    if (accepted) setUpgradePrompt(false);
  }

  function downloadCsv() {
    if (!workspace || !state) return;
    const conversion = editorCurrency(state, workspace);
    const csv = buildAmortizationCsv(
      workspace.loans,
      workspace.payments,
      workspace.baseCurrency,
      language,
      todayDate(),
      { currency: conversion.currency, rate: conversion.rate },
    );
    const fileName = `budgify-${state.activeMode}-amortization.csv`;
    runExport(saveCsv(csv, fileName), "export.failed");
  }

  /** Shows a failed save or print, and clears the message from an earlier try. */
  function runExport(action: Promise<void>, failure: TranslationKey) {
    setError((now) => (now === t(failure) ? "" : now));
    action.catch(() => {
      if (isCurrent()) setError(t(failure));
    });
  }

  if (loading || auth.status === "loading")
    return (
      <main className="loading-screen" aria-live="polite">
        Budgify
      </main>
    );
  if (recovery)
    return (
      <main className="recovery-screen">
        <h1>{t("storage.recovery")}</h1>
        <p>{error}</p>
        <button
          className="button danger"
          onClick={() => {
            if (repository && window.confirm(t("common.resetConfirm")))
              void repository
                .reset(createInitialState(todayDate()))
                .then((next) => {
                  setState(next);
                  setStorageMode(repository.mode);
                  setError("");
                  setRecovery(false);
                  void go("dashboard");
                })
                .catch((caught: unknown) => setError(errorText(caught)));
          }}
        >
          {t("common.reset")}
        </button>
      </main>
    );
  if (!state || !repository)
    return (
      <main className="recovery-screen" role="alert">
        {error}
      </main>
    );
  if (auth.status === "error")
    return (
      <main className="recovery-screen" role="alert">
        <p>{t("app.configError")}</p>
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setAuth({ status: "loading" });
            setAuthAttempt((count) => count + 1);
          }}
        >
          {t("api.retry")}
        </button>
      </main>
    );
  if (!session)
    return (
      <SignInScreen
        language={language}
        t={t}
        notice={sessionExpired ? t("auth.expired") : undefined}
        onSignIn={async (email, password) => {
          const next = await auth.manager.signIn(email, password);
          setSessionExpired(false);
          setSession(next);
          void go("dashboard");
        }}
        onLanguage={(next) => void updateSignedOutLanguage(next)}
      />
    );
  if (!session.signInId)
    return (
      <main className="loading-screen" aria-live="polite">
        Budgify
      </main>
    );
  if (preferences.status === "loading") return <PreferencesLoading t={t} />;
  if (preferences.status === "failed")
    return (
      <PreferencesLoadError
        onRetry={preferences.reload}
        onSignOut={signOut}
        t={t}
      />
    );
  const saving = preferences.status === "saving";
  if (!session.workspace && starting) {
    const personal = session.user.id;
    return (
      <WorkspaceSetup
        key={session.signInId}
        start={starting}
        startingRegion={state.workspaces[state.activeMode].region}
        firstSetup={!state.hasChosenWorkspace}
        rememberedCurrency={(mode) =>
          rememberedCurrency(localState!, personal, mode)
        }
        language={language}
        onLanguage={setPickedLanguage}
        onContinue={(region, choices) => void chooseWorkspace(region, choices)}
        saving={saving}
        storageMode={storageMode}
        t={t}
        error={saveFailed ? t("preferences.saveError") : error}
      />
    );
  }
  if (!workspace || !aggregate)
    return (
      <main className="recovery-screen" role="alert">
        {t("storage.recovery")}
      </main>
    );

  const activeWorkspace = workspace;
  const activeSession = session;
  function renderContent() {
    if (!state || !aggregate) return null;
    if (state.activeMode === "business" && business.state.status !== "ready")
      return (
        <>
          {nameNotice}
          <BusinessLoadStatus
            status={business.state.status}
            onRetry={business.reload}
            t={t}
          />
        </>
      );
    return (
      <>
        {nameNotice}
        <StorageBanner storageMode={storageMode} t={t} />
        {activeWorkspace.baseCurrency !== activeWorkspace.displayCurrency &&
          exchangeRateFor(state, activeWorkspace) === null && (
            <div className="storage-banner" role="status">
              {t("currency.unavailable")}
            </div>
          )}
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}
        {phoneNotice}
        {view === "dashboard" && (
          <Dashboard
            state={state}
            workspace={activeWorkspace}
            userName={activeSession.user.name}
            t={t}
            go={(next) => void go(next)}
            mastery={
              <ScoreWidget
                state={challenges.state}
                t={t}
                onRetry={challenges.reload}
                onOpen={(number) => {
                  setMasteryChallenge(number);
                  void go("quest");
                }}
              />
            }
          />
        )}
        {(view === "loans" || view === "income") && (
          <LedgerPage
            state={state}
            workspace={activeWorkspace}
            view={view}
            highlightKey={highlight}
            onAddLoan={() => setLoanDialog("new")}
            onEditLoan={setLoanDialog}
            onDeleteLoan={(loan) => void deleteLoan(loan)}
            onAddIncome={() => setIncomeDialog("new")}
            onEditIncome={setIncomeDialog}
            onDeleteIncome={(entry) => void deleteIncome(entry)}
            t={t}
          />
        )}
        {view === "calendar" && (
          <CalendarPage
            state={state}
            workspace={activeWorkspace}
            onMarkPaid={(loanId, index) => void markPaid(loanId, index)}
            t={t}
          />
        )}
        {view === "quest" && (
          <ChallengePanel
            state={challenges.state}
            saving={challenges.saving}
            selected={masteryChallenge}
            t={t}
            onSelect={setMasteryChallenge}
            onAnswer={challenges.answer}
            onRetry={challenges.reload}
          />
        )}
        {view === "reports" && (
          <ReportsPage
            state={state}
            workspace={activeWorkspace}
            aggregate={aggregate}
            onCsv={downloadCsv}
            onPrint={() => runExport(printPage(), "print.failed")}
            onExport={runExport}
            business={reportSources}
            t={t}
          />
        )}
        <AppFooter
          workspace={state.activeMode}
          onReset={() => void resetApp()}
          t={t}
        />
      </>
    );
  }

  function renderDialogs() {
    if (!state) return null;
    return (
      <>
        {loanDialog && (
          <LoanEditor
            loan={loanDialog === "new" ? undefined : loanDialog}
            state={state}
            locked={
              loanDialog !== "new" &&
              activeWorkspace.payments.some(
                (payment) => payment.loanId === loanDialog.id,
              )
            }
            workspace={activeWorkspace}
            language={language}
            t={t}
            onSave={saveLoan}
            onClose={() => setLoanDialog(null)}
          />
        )}
        {incomeDialog && (
          <IncomeEditor
            entry={incomeDialog === "new" ? undefined : incomeDialog}
            state={state}
            workspace={activeWorkspace}
            t={t}
            onSave={saveIncome}
            onClose={() => setIncomeDialog(null)}
          />
        )}
        {upgradePrompt && (
          <Dialog
            title={t("loans.businessLimit")}
            onClose={() => setUpgradePrompt(false)}
            footer={
              <>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => setUpgradePrompt(false)}
                >
                  {t("common.cancel")}
                </button>
                <button
                  type="button"
                  className="button primary"
                  onClick={() => void acceptUpgrade()}
                >
                  {t("loans.upgrade")}
                </button>
              </>
            }
          >
            <p className="dialog-copy">{t("loans.businessLimit")}</p>
          </Dialog>
        )}
      </>
    );
  }

  function renderPage() {
    if (view === "settings")
      return (
        <SettingsPage
          profile={profile}
          history={profileHistory}
          language={language}
          t={t}
          preferences={
            <WorkspacePreferencesSection
              inUse={{
                workspace: activeWorkspace.mode,
                currency: activeWorkspace.displayCurrency,
                language,
              }}
              saving={saving}
              onSave={savePreferences}
              t={t}
            />
          }
          appSections={
            <>
              <PaymentRemindersSection
                reminders={reminders}
                smallBusiness={activeWorkspace.mode === "business"}
                t={t}
              />
              <ThisPhoneSection t={t} />
            </>
          }
        />
      );
    if (view === "business-settings" && businessSettingsStore && !leaveSettings)
      return (
        <BusinessSettingsPage
          store={businessSettingsStore}
          language={language}
          t={t}
        />
      );
    return renderContent();
  }

  function renderHeader() {
    if (!state) return null;
    return (
      <header className="top-bar">
        <a className="wordmark" href="#dashboard">
          {t("app.name")} <span>/ {t(pageLabel(view))}</span>
        </a>
        <SearchBox
          key={`${sessionKey}-${language}`}
          search={searchRecords}
          onSelect={openResult}
          t={t}
        />
        <div className="toolbar-controls">
          <WorkspaceIndicator workspace={state.activeMode} t={t} />
          <label className="visually-group">
            <span className="sr-only">{t("common.currency")}</span>
            <select
              aria-label={t("common.currency")}
              value={state.workspaces[state.activeMode].displayCurrency}
              disabled={saving}
              onChange={(event) =>
                saveFromTopBar({ currency: event.target.value as Currency })
              }
            >
              <option value="COP">COP</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <label className="visually-group">
            <span className="sr-only">{t("common.language")}</span>
            <select
              aria-label={t("common.language")}
              value={language}
              disabled={saving}
              onChange={(event) =>
                saveFromTopBar({ language: event.target.value as Language })
              }
            >
              <option value="en">{t("language.english")}</option>
              <option value="es">{t("language.spanish")}</option>
            </select>
          </label>
          <UserMenu
            user={activeSession.user}
            savedName={profile.profile?.name}
            theme={state.theme}
            onTheme={(next) => void updateTheme(next)}
            onSettings={() => void go("settings")}
            onSignOut={signOut}
            onBusinessSettings={
              state.activeMode === "business"
                ? () => void go("business-settings")
                : undefined
            }
            t={t}
          />
        </div>
      </header>
    );
  }

  return (
    <div className="app-shell">
      <aside className="navigation-rail">
        <a
          className="brand-mark"
          href="#dashboard"
          aria-label="b. Budgify home"
        >
          b.
        </a>
        <nav aria-label="Main navigation">
          {navigation.map((item) => (
            <a
              key={item.view}
              href={`#${item.view}`}
              aria-label={t(item.label)}
              aria-current={view === item.view ? "page" : undefined}
              title={t(item.label)}
            >
              <span aria-hidden="true">{item.icon}</span>
              <span className="nav-label">{t(item.label)}</span>
            </a>
          ))}
          <a
            href="#reports"
            aria-label={t("nav.reports")}
            aria-current={view === "reports" ? "page" : undefined}
            title={t("nav.reports")}
          >
            <span aria-hidden="true">▧</span>
            <span className="nav-label">{t("nav.reports")}</span>
          </a>
        </nav>
      </aside>
      <main className="main-content">
        {renderHeader()}
        <div className="content-wrap" key={sessionKey}>
          {/* The Settings section shows its own message. */}
          {saveFailed && (
            <div className="error-banner" role="alert">
              {t("preferences.saveError")}
            </div>
          )}
          {renderPage()}
          {state.activeMode === "personal" && <DesktopDataNotice t={t} />}
        </div>
      </main>
      {renderDialogs()}
    </div>
  );
}

/** Reset clears Personal data, so only a Personal session offers it. */
function AppFooter({
  workspace,
  onReset,
  t,
}: {
  workspace: WorkspaceMode;
  onReset: () => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <footer className="app-footer">
      <span>{t("app.estimateNotice")}</span>
      {workspace === "personal" && (
        <button type="button" className="text-button" onClick={onReset}>
          {t("common.reset")}
        </button>
      )}
    </footer>
  );
}

function BusinessLoadStatus({
  status,
  onRetry,
  t,
}: {
  status: "idle" | "loading" | "error" | "ready";
  onRetry: () => void;
  t: (key: TranslationKey) => string;
}) {
  if (status === "error")
    return (
      <div className="error-banner" role="alert">
        <p>{t("api.loadError")}</p>
        <button type="button" className="button secondary" onClick={onRetry}>
          {t("api.retry")}
        </button>
      </div>
    );
  return (
    <p className="storage-banner" role="status">
      {t("api.loading")}
    </p>
  );
}

function SettledBy({
  payment,
  t,
}: {
  payment: Payment | undefined;
  t: (key: TranslationKey) => string;
}) {
  if (!payment?.settledBy) return null;
  return (
    <span className="small muted">
      {t("audit.settledBy")} {personLabel(payment.settledBy)}
    </span>
  );
}

function CalendarPage({
  state,
  workspace,
  onMarkPaid,
  t,
}: {
  state: AppState;
  workspace: Workspace;
  onMarkPaid: (loanId: string, index: number) => void;
  t: (key: TranslationKey) => string;
}) {
  const shownCurrency = editorCurrency(state, workspace).currency;
  const locale = localeFor(state.language, workspace.displayCurrency);
  const aggregate = aggregateWorkspace(
    workspace.loans,
    workspace.payments,
    workspace.income,
    workspace.baseCurrency,
    todayDate(),
  );
  const entries = aggregate.calendarEntries;
  const columns: DataColumn<(typeof entries)[number]>[] = [
    { key: "loan", label: t("loans.name"), value: (entry) => entry.loanName },
    {
      key: "date",
      label: t("common.dueDate"),
      value: (entry) => entry.installment.dueDate,
      render: (entry) =>
        formatLocaleDate(entry.installment.dueDate, state.language),
    },
    {
      key: "amount",
      label: t("common.amount"),
      value: (entry) => entry.installment.amountMinor,
      render: (entry) =>
        formatDisplayMoney(
          entry.installment.amountMinor,
          state,
          workspace,
          locale,
        ),
    },
    {
      key: "principal",
      label: t("common.principal"),
      value: (entry) => entry.installment.principalMinor,
      render: (entry) =>
        formatDisplayMoney(
          entry.installment.principalMinor,
          state,
          workspace,
          locale,
        ),
    },
    {
      key: "interest",
      label: t("common.interest"),
      value: (entry) => entry.installment.interestMinor,
      render: (entry) =>
        formatDisplayMoney(
          entry.installment.interestMinor,
          state,
          workspace,
          locale,
        ),
    },
    {
      key: "late",
      label: t("calendar.lateInterest"),
      value: (entry) => entry.lateInterestMinor,
      render: (entry) =>
        formatDisplayMoney(entry.lateInterestMinor, state, workspace, locale),
    },
    {
      key: "status",
      label: t("common.status"),
      value: (entry) => entry.status,
      render: (entry) =>
        statusBadge(entry.status, t(statusLabels[entry.status])),
    },
  ];
  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">
            {shownCurrency} · {t("app.estimateNotice")}
          </p>
          <h1>{t("calendar.title")}</h1>
        </div>
      </div>
      <DataTable
        rows={entries}
        columns={columns}
        rowKey={(entry) => `${entry.loanId}-${entry.installment.index}`}
        searchLabel={t("common.search")}
        actionsLabel={t("common.actions")}
        recordsLabel={t("common.records")}
        searchText={(entry) =>
          `${entry.loanName} ${entry.status} ${entry.installment.dueDate}`
        }
        emptyText={t("calendar.empty")}
        actions={(entry) =>
          entry.status !== "Paid" ? (
            <button
              type="button"
              className="button small-button"
              onClick={() => onMarkPaid(entry.loanId, entry.installment.index)}
            >
              {t("calendar.markPaid")}
            </button>
          ) : (
            <span className="audit-note">
              <span className="small muted">{entry.paidDate}</span>
              <SettledBy
                payment={workspace.payments.find(
                  (item) =>
                    item.loanId === entry.loanId &&
                    item.installmentIndex === entry.installment.index,
                )}
                t={t}
              />
            </span>
          )
        }
      />
    </section>
  );
}
