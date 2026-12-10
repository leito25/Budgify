# Plan: loans and income report

Behavior is described in [`docs/specs/loans-and-income-report.md`](../../specs/loans-and-income-report.md). This change needs no new dependency, API route or migration.

## Files that change

### Domain and shared code

| File                                         | Change                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared/domain/loans-income-report.ts` (new) | Pure `buildLoansIncomeReport(workspace data, as-of date)`: summary figures, active and paid-off loans, recurring and one-time income, in base-currency minor units. Builds on `aggregateWorkspace`, and adds late interest on unpaid installments and total active debt. |
| `shared/domain/loans-income-csv.ts` (new)    | CSV from that model, with header details, summary, four sections, translated headings and display-currency conversion.                                                                                                                                                   |
| `shared/domain/csv.ts` (new)                 | Cell quoting, and a separate text cell that neutralizes formulas. Numbers, including negative ones, are not altered.                                                                                                                                                     |
| `shared/domain/reports.ts`                   | Use the shared quoting. Amortization CSV output stays byte for byte the same.                                                                                                                                                                                            |
| `shared/i18n/en.ts`, `shared/i18n/es.ts`     | Add the report switch, column headings, header, empty, loading and error text. Reuse the existing `reports.loansIncome.*` keys.                                                                                                                                          |

### UI

| File                                            | Change                                                                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/reports/ReportsPage.tsx`                   | Report switch at the top; Loan summary is the default.                                                                                      |
| `src/reports/LoanSummary.tsx` (new)             | The current summary, moved without changes in behavior.                                                                                     |
| `src/reports/LoansIncomeReport.tsx` (new)       | The preview sheet, print and CSV buttons. Preview and CSV use one report model.                                                             |
| `src/reports/use-business-report-data.ts` (new) | Loads Small Business records and business settings together when the report opens: loading, error with retry, or ready. Drops late results. |
| `src/reports/reports.css` (new)                 | White sheet with the `--print-*` tokens in both themes, fonts, phone width, and page breaks that keep rows whole.                           |
| `src/App.tsx`                                   | Pass both Small Business stores and a way to wait for pending saves to the Reports page.                                                    |
| `shared/styles/print.css`                       | Only if needed to hide the switch or let the new sheet break across pages.                                                                  |

### Sample data, tests and settings

| File                                                          | Change                                                                           |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `api/sample_data.py`                                          | "Coffee equipment" first falls due 10 days before today instead of 5 days after. |
| `tests/api/test_sample_data.py`, `tests/unit/fake-backend.ts` | Match the new date.                                                              |
| `vite.config.ts`                                              | `testTimeout` back to `1000`; it was raised to `5000`.                           |
| `tests/unit/app.test.tsx`, `tests/unit/hooks.test.ts`         | Only as needed to bring slow tests under one second.                             |
| New test files                                                | Listed under Proof.                                                              |
| `docs/Status.md`                                              | Record the build and its results.                                                |

## Order of work

1. **Test speed.** Time the existing vitest and pytest tests, set the one-second limit and speed up any test over it. Do this first so new tests are held to it.
2. **Report figures.** Write the unit tests, then `loans-income-report.ts`.
3. **CSV.** Write the unit tests, then `csv.ts`, `loans-income-csv.ts` and the `reports.ts` change. The existing amortization tests must pass unchanged.
4. **Translations.** Add English and Spanish keys and run `npm run check:i18n`.
5. **Sample data.** Move the date, update the fixtures and fix any test that assumed no overdue business loan.
6. **Personal report.** Split `ReportsPage`, then add the switch, preview, print, CSV and styles.
7. **Small Business report.** Add the loading hook, company name and waiting for pending saves.
8. **End-to-end tests.** Add them, then run `npm run check` and `npm run build`.
9. **Finish the build.** Compare preview and print by hand in Light and Dark, with enough rows for two pages, and update `docs/Status.md`.

## Risks

- **Stale Small Business totals.** A save such as "Mark paid" can still be pending when the person opens Reports. The report waits for pending saves before it loads.
- **Reload loop.** Calling the app's `business.reload()` from the report would clear the shared data and could remount the page repeatedly. The report loads its own snapshot instead.
- **Late responses.** A load can finish after a sign-out or workspace switch. The hook drops it, and a test covers this.
- **Figures disagreeing.** The report reuses `aggregateWorkspace` so it matches the Dashboard.
- **Month end.** An unpaid installment from last month that is still in grace is in neither "this month" nor "overdue", so it is left out of monthly obligations. This is current behavior and is kept; it still counts in total active debt.
- **Amortization CSV formulas.** The existing export does not neutralize formulas. The intent keeps its behavior, so this plan does not fix it. Fixing it is a small addition if wanted.
- **Sample date change.** It affects Small Business dashboard figures and tests that pick the first unpaid installment. Stored records are not rewritten.
- **One-second limit.** `app.test.tsx` and `hooks.test.ts` have timed out under load before. pytest has no per-test limit without a new dependency, so its times are checked by hand.
- **Print differences.** Browsers break pages differently, and automated tests cannot judge the printed layout.
- **App size.** `App.tsx` is already large, so report logic stays in `src/reports/` and `shared/`.

## Proof

### Unit tests

`tests/unit/loans-income-report.test.ts`, with a fixed date:

- Active and paid-off loans are separated.
- Total active debt equals remaining principal plus scheduled interest plus late interest; paid installments add nothing.
- Monthly obligations include this month's and overdue unpaid installments, and exclude late interest.
- Recurring and one-time income are separate; one-time income changes neither net balance nor debt-to-income.
- Net balance can be negative; with no recurring income, debt-to-income is empty (shown as `—`).
- Figures match `aggregateWorkspace`, and an empty workspace works.

`tests/unit/loans-income-csv.test.ts`:

- Sections, English and Spanish headings, currency in column headings, and `—`.
- Display-currency conversion leaves the input unchanged; with no rate, base currency and the notice.
- Commas, quotes, line breaks, `ñ` and markup survive as text.
- Text starting with `=`, `+`, `-`, `@`, tab or carriage return is neutralized, including the company name; negative amounts stay numbers.

`tests/unit/loans-income-page.test.tsx`:

- Switching reports; preview figures and sections; markup shown as text.
- Company name only in Small Business and only when saved; no personal settings anywhere.
- Small Business: no print or export while loading or after a failure; retry works.
- A pending save finishes before the figures load.
- A load that finishes after sign-out or a workspace switch is ignored.

Existing tests: `reports.test.ts`, `i18n.test.ts`, `layout.test.ts`, `seed.test.ts` and `test_sample_data.py` (now expects one overdue business loan). Every unit test, old and new, runs in under one second.

### End-to-end tests

`tests/e2e/reports.spec.ts`, in all four browser projects, with the fixed date:

- Personal sample data: the report shows the expected figures and an overdue loan; print is requested; the CSV downloads with matching contents.
- Small Business sample data: company name, an overdue loan, both kinds of income, and CSV contents.
- A newly saved income entry appears in the report.
- Changing the display currency updates preview and CSV, and stored amounts are unchanged; with no rate, base currency and the notice.
- Spanish labels with user text unchanged.
- In Dark mode, and with print media emulated, the sheet is white with `#073B4C` ink.
- Accessibility scan in Light and Dark.
- No horizontal overflow at phone width.

The existing loan summary test in `app.spec.ts` passes unchanged.

### Commands

`npm run check` and `npm run build` pass.
