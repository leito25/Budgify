# Loans & Income report

**Status: planned, not yet built.**

## What it is

A report on the Reports page, in both Personal and Small Business, that brings together active and paid-off loans, recurring and one-time income, monthly obligations, net monthly balance and debt-to-income. It sits alongside the one-page loan summary and the amortization CSV, which keep their current behavior. It has its own preview, print (or save as PDF in the browser) and CSV export.

## Figures

- Totals are calculated by pure domain logic in `shared/`, from fresh, settled workspace data.
- Total active debt is remaining principal, remaining scheduled interest and estimated late interest, shown separately and then totalled.
- Monthly obligations are unpaid installments due in the current calendar month plus overdue unpaid installments. They exclude late interest, and so do net monthly balance and debt-to-income.
- Only recurring income counts toward cash flow and debt-to-income; one-time income appears separately. With no recurring income, debt-to-income is an em dash.
- Amounts use the workspace's display currency and cached exchange rate. Stored amounts are not rewritten. With no rate, the report uses the base currency and says conversion is unavailable.

## Presentation

- The preview is one continuous white sheet with Midnight ink (`#073B4C`), also in Dark mode. Printing breaks across pages.
- In Small Business, the header shows the saved company name, if any, and the workspace mode. Personal settings never appear.
- User-entered text is shown and exported as plain text, never as markup or spreadsheet formulas.
- UI text is in English and Spanish.

## Sample data

Both sample workspaces have active loans, an overdue example, and recurring and one-time income. One Small Business sample loan's first due date moves into the past, in fresh databases only.

## Not included

Server-side PDF generation, emailing reports, combining both workspaces in one report, and historical or per-transaction exchange rates.
