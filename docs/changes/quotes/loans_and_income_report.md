# Intent: loans and income report

## Problem

Budgify currently only exports a loan amortization CSV and a one-page loan summary. Users in both Personal and Small Business workspaces have no single report that brings together their loans and their income to show their full debt, cash flow, and debt-to-income picture.

## Proposed outcome

A unified Loans & Income report available in both Personal and Small Business workspaces. It summarizes active and paid-off loans, recurring and one-time income, monthly obligations, net monthly balance, and debt-to-income ratio. Users see an on-screen preview of the report styled like the printed page, can print it (or save it as a PDF via the browser), and can export it as a CSV.

## Constraints

- Works in both Personal (using local browser storage) and Small Business (using the shared backend data) workspaces.
- All totals, balances, monthly obligations, and debt-to-income figures are calculated deterministically by pure domain logic in `shared/` (never trusted from ad-hoc UI state), respecting the `shared/` vs. `src/` layout rules.
- Amounts in the preview, print view, and CSV export use the workspace's selected display currency and cached exchange rate, without rewriting stored base-currency amounts. If no exchange rate is available, the report falls back to base currency and states that conversion is unavailable.
- Monthly obligations include unpaid installments due in the current calendar month plus overdue unpaid installments. Only recurring income counts toward monthly cash flow and debt-to-income; one-time income appears separately. If recurring income is zero, debt-to-income shows an em dash (`—`).
- Anything typed by the user (loan names, descriptions, income labels, company name) appears on the report and CSV as plain text, never as markup or executable formulas.
- The on-screen report preview and printed output stay on a white sheet with Midnight ink (`#073B4C`) even in Dark mode, because they represent the printed page.
- Full English and Spanish UI text, keeping user-entered text as entered.
- Every unit test, old and new, runs in under a second on this computer, because CI runs on a much slower machine.
- No new dependencies unless the plan makes the case for one.

## Decisions

- **Small Business metadata:** In Small Business mode, the report header shows the company name from Business settings if one has been saved, along with the workspace mode. Personal reports never include personal settings (name, address, email, phone), keeping generated documents separate from personal settings.
- **Preview and print:** The on-screen preview is a single continuous sheet that grows with the user's loans and income, while printing breaks across pages naturally. Visual parity between preview and print is checked by hand; automated tests verify the rendered figures, sections, and CSV contents.
- **No stale totals:** Report totals are computed from fresh, settled workspace data, never from pending or cached unsaved edits.
- **Sample data readiness:** On a fresh copy, both the Personal and Small Business sample data include active loans, an overdue example, and recurring and one-time income, so the report is immediately populated with realistic figures from the first visit. Personal sample data already does. For Small Business, one sample loan's first due date moves into the past so that it is overdue; this applies to fresh databases only, and existing databases are not rewritten.
- **Existing reports:** The Loans & Income report is added to the Reports page alongside the one-page loan summary and the amortization CSV, which keep their current behavior. Each report has its own preview, print and CSV export.
- **Total active debt:** The report shows remaining principal, remaining scheduled interest and estimated late interest separately, plus their total as total active debt. Monthly obligations, and therefore net monthly balance and debt-to-income, exclude late interest, as today.

## Not in this change

- Server-side PDF generation or emailing reports.
- Combining Personal and Small Business data into a single report.
- Historical or per-transaction exchange rates.
- Using personal settings (name, address, email, phone) on generated documents.

## Success criteria

1. `npm run check` passes.
2. Users in both Personal and Small Business workspaces can preview, print (on a white sheet in light mode), and export the Loans & Income report as a CSV.
3. The report accurately separates recurring and one-time income, calculates monthly obligations and net balance, and displays `—` for debt-to-income when recurring income is zero.
4. Changing the workspace's display currency updates the report preview and CSV export without altering stored base-currency records, and offline fallback works when no rate is cached.
5. User-entered text containing special characters renders safely as plain text in both the preview and CSV export.
6. Both English and Spanish translations pass parity checks, and automated accessibility checks pass in Light and Dark modes.
